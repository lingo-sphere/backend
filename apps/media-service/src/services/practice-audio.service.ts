import { BadRequestException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import { generateTTS } from '@libs/common/src/utils/audio.util';
import { generateEdgeTTS } from '@libs/common/src/utils/tts.util';
import { speakingTtsHash, speakingTtsKey, speakingTtsText } from '@libs/common/src/utils/speaking-tts.util';
import { ipaMediaKey, validatedInput } from '@libs/common/src/utils/ipa-admin.util';
import { SpeakingTtsDto } from '../dto/speaking-tts.dto';
import { MediaFile, MediaFileModel } from '../schemas/media-file.schema';
import { MediaStorageService } from './media-storage.service';

@Injectable()
export class PracticeAudioService {
  private readonly logger = new Logger(PracticeAudioService.name);
  private readonly pendingDialogue = new Map<string, Promise<any>>();
  constructor(@InjectModel(MediaFile.name) private readonly mediaFileModel: MediaFileModel,
    private readonly storage: MediaStorageService) {}

  async generateSpeakingDialogue(input: SpeakingTtsDto): Promise<any> {
    const dto = validatedInput(SpeakingTtsDto, input);
    const text = speakingTtsText(dto.text);
    if (!text) throw new BadRequestException('Lời thoại AI không được trống');
    const key = speakingTtsKey(text, dto.voice);
    const pending = this.pendingDialogue.get(key); if (pending) return pending;
    const promise = this.createDialogueAudio(text, dto.voice, key);
    this.pendingDialogue.set(key, promise);
    try { return await promise; } finally { this.pendingDialogue.delete(key); }
  }

  private async createDialogueAudio(text: string, voice: string, key: string) {
    const hash = speakingTtsHash(text, voice);
    const response = (row: any, cached: boolean) => ({ media_id: String(row._id || row.media_id), storage_key: row.storage_key,
      tts_text_hash: hash, voice, duration_seconds: row.duration_seconds, cached });
    const existing = await this.storage.assetAvailable(key);
    if (existing) {
      if (existing.tts_text_hash !== hash || existing.tts_voice !== voice) throw new ServiceUnavailableException('Audio TTS không khớp lời thoại hiện tại');
      return response(existing, true);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([generateEdgeTTS(text, voice), new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('TTS timeout')), 45000);
      })]);
      if (!result?.audioBuffer?.length || !Number.isFinite(result.durationMs) || result.durationMs <= 0) throw new Error('TTS không trả audio hợp lệ');
      const row = await this.storage.storeSystemAsset({ folder: 'practice/speaking/dialogue', filename: hash + '.mp3',
        mime_type: 'audio/mpeg', data: result.audioBuffer.toString('base64'), source_service: 'MEDIA', duration_seconds: result.durationMs / 1000 },
        { storageKey: key, metadata: { source: 'SPEAKING_DIALOGUE_TTS', tts_text_hash: hash, tts_voice: voice, alt_text_en: text.slice(0, 200) } });
      return { ...response(row, false), duration_seconds: result.durationMs / 1000 };
    } catch (error: unknown) {
      this.logger.warn('Speaking dialogue TTS failed: ' + (error instanceof Error ? error.message : String(error)));
      throw new ServiceUnavailableException('Chưa tạo/lưu được audio TTS; hãy thử lại.');
    } finally { if (timer) clearTimeout(timer); }
  }

  async generateAndUploadAudio(text: string, category: 'listening' | 'speaking' = 'listening'): Promise<{
    media_id: string; storage_key: string; url: string; duration_seconds: number; cached?: boolean;
  } | null> {
    if (!text?.trim()) return null;
    const textHash = createHash('sha256').update(text.trim().toLowerCase().replace(/\s+/g, ' ')).digest('hex').substring(0, 32);
    const key = 'practice/' + category + '/audio/' + textHash + '.mp3';
    const cached = await this.mediaFileModel.findOne({ status: 'CONFIRMED', isDeleted: { $ne: true }, is_active: true,
      is_marked_for_deletion: { $ne: true }, storage_key: { $in: [key, 'practice/speaking/audio/' + textHash + '.mp3', 'practice/listening/audio/' + textHash + '.mp3'] } }).lean();
    if (cached && await this.storage.assetAvailable(cached.storage_key)) return { media_id: String(cached._id), storage_key: ipaMediaKey(cached.storage_key),
      url: ipaMediaKey(cached.storage_key), duration_seconds: cached.duration_seconds || 0, cached: true };
    const tts = await generateTTS(text); if (!tts?.audioBuffer?.length) return null;
    const duration = Math.max(1, Math.round(tts.durationMs / 1000));
    const row = await this.storage.storeSystemAsset({ folder: 'practice/' + category + '/audio', filename: textHash + '.mp3',
      mime_type: 'audio/mpeg', data: tts.audioBuffer.toString('base64'), source_service: 'MEDIA', duration_seconds: duration },
      { storageKey: key, metadata: { source: 'PRACTICE_AUDIO', tts_text_hash: textHash, alt_text_en: text.slice(0, 200) } });
    return { media_id: row.media_id, storage_key: row.storage_key, url: row.storage_key, duration_seconds: duration, cached: false };
  }
}
