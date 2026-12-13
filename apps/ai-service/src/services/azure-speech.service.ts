import { AiStage, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { azureSpeechCapacity } from '@libs/config/src/ai-capacity.config';
import { budgetSignal, budgetDelay } from '@libs/common/src/utils/request-budget.util';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash, randomUUID } from 'crypto';
import { spawn } from 'child_process';
import { access, mkdtemp, writeFile, rm } from 'fs/promises';
import { constants } from 'fs';
import { tmpdir } from 'os';
import { delimiter, join } from 'path';
import * as sdk from 'microsoft-cognitiveservices-speech-sdk';
import { AzureSpeechUsage, AzureSpeechUsageDocument } from '../schemas/azure-speech-usage.schema';
import { AzureSpeechUsageService, AzureUsageContext } from './azure-speech-usage.service';
import { AiCacheService } from './ai-cache.service';
import { AiCacheType } from '../schemas/ai-cache.schema';
import { AZURE_SPEAKING_VERSION, AzureAssessment, normalizeAzureAssessment } from '@libs/common/src/utils/azure-speaking.util';
import { analyzeSpeakingAudioQuality, SpeakingAudioQualityReport } from '@libs/common/src/utils/speaking-audio-quality.util';

export interface SpeakingAudioInspection { pcm: Buffer; quality: SpeakingAudioQualityReport; sha256: string }

let cachedFfmpegPath: string | null = null;
const audioLogger = new Logger('SpeakingAudioDecode');

/** Prefer the configured/system executable; use the installed platform binary
 * for local/PM2 installations where ffmpeg has not been added to PATH. */
export async function resolveSpeakingFfmpegPath(env: NodeJS.ProcessEnv = process.env): Promise<string> {
  if (env === process.env && cachedFfmpegPath) return cachedFfmpegPath;
  const executable = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const usable = async (path: string) => { try { await access(path, constants.X_OK); return true; } catch { return false; } };
  const fromPath = async (command: string) => {
    for (const directory of (env.PATH || env.Path || '').split(delimiter).filter(Boolean)) {
      const candidate = join(directory.replace(/^"|"$/g, ''), command);
      if (await usable(candidate)) return candidate;
    }
    return undefined;
  };
  const configured = env.FFMPEG_PATH?.trim();
  if (configured) {
    // An explicit override is authoritative. Do not mask a broken deployment setting.
    const resolved = /[\\/]/.test(configured)
      ? await usable(configured) ? configured : undefined
      : await fromPath(configured);
    if (!resolved) throw new Error('FFMPEG_UNAVAILABLE');
    if (env === process.env) cachedFfmpegPath = resolved;
    return resolved;
  }
  const system = await fromPath(executable);
  if (system) {
    if (env === process.env) cachedFfmpegPath = system;
    return system;
  }
  try {
    const bundled = (require('@ffmpeg-installer/ffmpeg') as { path: string }).path;
    if (bundled && await usable(bundled)) {
      if (env === process.env) cachedFfmpegPath = bundled;
      return bundled;
    }
  } catch { /* Unsupported/missing optional platform package is not a valid executable. */ }
  throw new Error('FFMPEG_UNAVAILABLE');
}

export function speakingAudioBytes(base64: string): Buffer {
  const clean = base64.replace(/^data:[^,]+,/, '').replace(/\s/g, '');
  if (clean.length > 12 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) throw new Error('AUDIO_INVALID');
  const bytes = Buffer.from(clean, 'base64');
  if (bytes.length < 100 || bytes.length > 8 * 1024 * 1024) throw new Error('AUDIO_SIZE_INVALID');
  return bytes;
}

export async function decodeSpeakingAudio(base64: string): Promise<Buffer> {
  const bytes = speakingAudioBytes(base64);
  let ffmpeg: string;
  try { ffmpeg = await resolveSpeakingFfmpegPath(); }
  catch (error) { audioLogger.error('FFMPEG_UNAVAILABLE: configured/system/bundled executable could not be resolved'); throw error; }
  const folder = await mkdtemp(join(tmpdir(), 'lingosphere-speech-'));
  try {
    const input = join(folder, 'recording'); await writeFile(input, bytes);
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-i', input, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', 'pipe:1'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      const chunks: Buffer[] = []; let length = 0, done = false;
      const finish = (error?: Error) => { if (done) return; done = true; budget.signal.removeEventListener('abort', expired); budget.dispose(); if (error) { child.kill(); reject(error); } else resolve(Buffer.concat(chunks)); };
      const budget = budgetSignal(20000);
      const expired = () => { audioLogger.warn('AUDIO_DECODE_TIMEOUT: exceeded decode or request budget'); finish(new Error('AUDIO_DECODE_TIMEOUT')); };
      budget.signal.addEventListener('abort', expired, { once: true });
      if (budget.signal.aborted) expired();
      child.on('error', (error: NodeJS.ErrnoException) => { audioLogger.error(`FFMPEG_UNAVAILABLE: spawn failed (${error.code || 'UNKNOWN'})`); finish(new Error('FFMPEG_UNAVAILABLE')); });
      // Drain stderr to prevent pipe backpressure; do not log raw provider/file content.
      child.stderr.resume();
      child.stdout.on('data', (chunk: Buffer) => { length += chunk.length; if (length > 32000 * 600) finish(new Error('AUDIO_TOO_LONG')); else chunks.push(chunk); });
      child.on('close', code => { if (!done && (code !== 0 || length < 3200)) audioLogger.warn(`AUDIO_DECODE_FAILED: ffmpeg exit=${code}, decoded_bytes=${length}`); finish(code !== 0 || length < 3200 ? new Error('AUDIO_DECODE_FAILED') : undefined); });
    });
  } finally { await rm(folder, { recursive: true, force: true }); }
}

@Injectable()
export class AzureSpeechService {
  private readonly logger = new Logger(AzureSpeechService.name);
  private lastExpiredSweepAt = 0;
  constructor(private readonly config: ConfigService, private readonly audit: AzureSpeechUsageService, private readonly cache: AiCacheService,
    @InjectModel(AzureSpeechUsage.name) private readonly logs: Model<AzureSpeechUsageDocument>) {}

  enabled() { return this.config.get<string>('AZURE_SPEECH_ENABLED') === 'true'; }
  async inspectAudio(audioData: string): Promise<SpeakingAudioInspection> {
    const pcm = await this.decodeAudio(audioData);
    return { pcm, quality: analyzeSpeakingAudioQuality(pcm), sha256: createHash('sha256').update(speakingAudioBytes(audioData)).digest('hex') };
  }
  private timeout() { return Math.min(180000, Math.max(15000, Number(this.config.get('AZURE_SPEECH_TIMEOUT_MS')) || 90000)); }

  /** Continuous recognition consumes the entire recording, including audio beyond 30 seconds. */
  @AiStage('AZURE_RECOGNITION', 'ACOUSTIC')
  async recognize(pcm: Buffer, reference: string, region: string, locale: string, prosody: boolean): Promise<{ segments: any[]; ids: string[] }> {
    const speech = sdk.SpeechConfig.fromSubscription(this.config.getOrThrow<string>('AZURE_SPEECH_KEY'), region);
    speech.speechRecognitionLanguage = locale;
    speech.outputFormat = sdk.OutputFormat.Detailed;
    speech.setProperty(sdk.PropertyId.Speech_SegmentationSilenceTimeoutMs, '1500');
    const push = sdk.AudioInputStream.createPushStream(sdk.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1));
    const audio = sdk.AudioConfig.fromStreamInput(push);
    const recognizer = new sdk.SpeechRecognizer(speech, audio);
    const assessment = new sdk.PronunciationAssessmentConfig(reference, sdk.PronunciationAssessmentGradingSystem.HundredMark, sdk.PronunciationAssessmentGranularity.Phoneme, false);
    assessment.enableProsodyAssessment = prosody; assessment.applyTo(recognizer);
    return new Promise((resolve, reject) => {
      let done = false; const segments: any[] = [], ids: string[] = [];
      const finish = (error?: Error) => {
        if (done) return; done = true; budget.signal.removeEventListener('abort', expired); budget.dispose();
        if (error) reject(error); else resolve({ segments, ids });
        // Settle the caller first; SDK cleanup must not hold a completed/failed job open.
        try { recognizer.close(() => {}, () => {}); } catch {}
        try { audio.close(); } catch {}
      };
      const budget = budgetSignal(this.timeout());
      const expired = () => finish(new Error('AZURE_TIMEOUT'));
      budget.signal.addEventListener('abort', expired, { once: true });
      if (budget.signal.aborted) { expired(); return; }
      recognizer.recognized = (_, event) => {
        if (event.result.reason !== sdk.ResultReason.RecognizedSpeech) return;
        try { segments.push(JSON.parse(event.result.properties.getProperty(sdk.PropertyId.SpeechServiceResponse_JsonResult))); ids.push(event.result.resultId); } catch { finish(new Error('AZURE_RESULT_INVALID')); }
      };
      recognizer.canceled = (_, event) => { if (event.reason === sdk.CancellationReason.Error) finish(new Error(`AZURE_CANCEL_${event.errorCode}`)); };
      recognizer.sessionStopped = () => finish();
      const data = Uint8Array.from(pcm); push.write(data.buffer); push.close();
      recognizer.startContinuousRecognitionAsync(() => {}, () => finish(new Error('AZURE_START_FAILED')));
    });
  }

  @AiStage('AUDIO_DECODE', 'MEDIA')
  private decodeAudio(base64: string) { return decodeSpeakingAudio(base64); }

  private async begin(context: Omit<AzureUsageContext, 'execution_id' | 'call_index'>) {
    for (let tries = 0; tries < 5; tries++) {
      const last = await this.logs.findOne({ user_id: context.user_id, request_id: context.request_id, turn_number: context.turn_number }).sort({ call_index: -1 }).lean();
      try { return await this.audit.begin({ ...context, execution_id: randomUUID(), call_index: (last?.call_index || 0) + 1 }); } catch (error) { if (error?.status !== 409 || tries === 4) throw error; }
    }
    throw new Error('AZURE_AUDIT_CONFLICT');
  }

  @AiStage('AZURE_ASSESSMENT', 'ACOUSTIC')
  async assess(input: { audio_data: string; reference?: string; user_id: string; request_id: string; exercise_id: string; exercise_title?: string; exercise_type: string; turn_number: number; learner_quota_log_id?: string }, inspection?: SpeakingAudioInspection): Promise<AzureAssessment> {
    if (!this.enabled()) throw new ServiceUnavailableException('AZURE_DISABLED');
    const region = this.config.getOrThrow<string>('AZURE_SPEECH_REGION'), locale = this.config.get<string>('AZURE_SPEECH_LOCALE') || 'en-US';
    if (!this.config.get<string>('AZURE_SPEECH_KEY') || !/^[a-z0-9]+$/.test(region)) throw new ServiceUnavailableException('AZURE_CONFIGURATION_INVALID');
    const prosody = this.config.get<string>('AZURE_SPEECH_ENABLE_PROSODY') === 'true';
    if (prosody && locale !== 'en-US') throw new ServiceUnavailableException('AZURE_PROSODY_LOCALE_UNSUPPORTED');
    const reference = input.reference?.trim() || '';
    if (reference.length > 15000) throw new Error('AZURE_REFERENCE_TOO_LONG');
    const audioHash = inspection?.sha256 || createHash('sha256').update(speakingAudioBytes(input.audio_data)).digest('hex');
    const context = { user_id: input.user_id, request_id: input.request_id, exercise_id: input.exercise_id, exercise_title: input.exercise_title, exercise_type: input.exercise_type, turn_number: input.turn_number, learner_quota_log_id: input.learner_quota_log_id,
      audio_sha256: audioHash, region, locale, mode: reference ? 'SCRIPTED' as const : 'UNSCRIPTED' as const, prosody_enabled: prosody, assessment_version: AZURE_SPEAKING_VERSION };
    const configuredRate = this.config.get<string>('AZURE_SPEECH_ESTIMATED_USD_PER_HOUR');
    const rate = configuredRate?.trim() ? Number(configuredRate) : undefined;
    const cacheKey = { provider: 'AZURE', version: AZURE_SPEAKING_VERSION, user: input.user_id, audioHash, reference, region, locale, prosody };
    const cached = await this.cache.getCachedResponse<AzureAssessment>(AiCacheType.EVALUATION, cacheKey);
    const row = await this.begin({ ...context, ...(cached?.version === AZURE_SPEAKING_VERSION ? { audio_duration_seconds: cached.duration_seconds } : {}), estimated_rate_usd_per_hour: rate });
    if (cached?.version === AZURE_SPEAKING_VERSION) { await this.audit.cacheHit(row._id); return cached; }
    const slots = this.logs.db.collection<any>('azure_speech_call_leases');
    const now = Date.now();
    if (now - this.lastExpiredSweepAt > 15000) {
      this.lastExpiredSweepAt = now;
      const expired = await slots.find({ expires_at: { $lt: new Date(now) } }).limit(50).toArray();
      if (expired.length) {
        await Promise.all(expired.map(lease => this.audit.finish(lease.owner, { status: 'TIMED_OUT', error_code: 'AZURE_WORKER_LEASE_EXPIRED' }).catch(() => {})));
      }
    }
    const concurrency = azureSpeechCapacity(key => this.config.get(key));
    const waiting = budgetSignal(150000);
    let slot: string | undefined;
    try {
      // Decode & run fast local VAD quality gate BEFORE occupying an Azure concurrency slot.
      const pcm = inspection?.pcm || await this.decodeAudio(input.audio_data);
      const duration = pcm.length / 32000;
      const audioQuality =
        this.config.get<string>('SPEAKING_AUDIO_QUALITY_GATE_ENABLED') === 'false'
          ? undefined
          : inspection?.quality || analyzeSpeakingAudioQuality(pcm);
      await this.logs.updateOne({ _id: row._id, status: 'STARTED' }, { $set: { audio_duration_seconds: duration } });
      if (audioQuality && !audioQuality.usable) {
        this.logger.warn(
          `SPEAKING_AUDIO_QUALITY_REJECTED: reason=${audioQuality.rejection_reason}, rms=${audioQuality.rms_dbfs}dBFS, speech=${audioQuality.speech_duration_seconds}s/${duration.toFixed(2)}s, clip=${audioQuality.clipping_ratio}`,
        );
        throw new Error('SPEAKING_AUDIO_REVIEW_REQUIRED');
      }
      await measureAiStage('AZURE_QUEUE', async () => {
      while (!slot && !waiting.signal.aborted) {
        for (let i = 0; i < concurrency; i++) {
          const slotId = `${region}:${i}`;
          try { const lock = await slots.updateOne({ _id: slotId, expires_at: { $lt: new Date() } }, { $set: { owner: row._id, expires_at: new Date(Date.now() + this.timeout() + 60000) } }, { upsert: true }); if (lock.modifiedCount || lock.upsertedCount) { slot = slotId; break; } } catch (error) { if (error.code !== 11000) throw error; }
        }
        if (!slot) await budgetDelay(100 + Math.floor(Math.random() * 120), waiting.signal);
      }
      if (!slot || waiting.signal.aborted) throw new Error('AZURE_TIMEOUT');
      }, 'QUEUE');
      if (!await this.audit.dispatched(row._id)) throw new Error('AZURE_ALREADY_DISPATCHED');
      const result = await this.recognize(pcm, reference, region, locale, prosody);
      const output: AzureAssessment = {
        ...normalizeAzureAssessment(result.segments, duration, reference, locale, result.ids),
        ...(audioQuality ? { audio_quality: audioQuality } : {}),
      };
      await Promise.all([
        this.audit.finish(row._id, { status: 'SUCCESS', provider_result_id: result.ids[0] }),
        this.cache.setCachedResponse(AiCacheType.EVALUATION, cacheKey, output, 7 * 86400).catch(() => {}),
      ]);
      return output;
    } catch (error) {
      await this.audit.finish(row._id, { status: ['AZURE_TIMEOUT', 'REQUEST_BUDGET_EXHAUSTED'].includes(error.message) ? 'TIMED_OUT' : 'FAILED', error_code: error.message });
      throw new ServiceUnavailableException({ message: 'Không chấm được audio bằng Azure; hãy thử lại sau.', error_code: /^[A-Z0-9_]{1,80}$/.test(error.message || '') ? error.message : 'AZURE_PROVIDER_UNAVAILABLE' });
    } finally { waiting.dispose(); if (slot) await slots.deleteOne({ _id: slot, owner: row._id }).catch(() => {}); }
  }
}
