import { measureAiStage } from './ai-telemetry.util';
import { normalizeToRelativePath } from './file-path.util';
import { createHash } from 'crypto';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';

export const RECORDING_RETENTION_DAYS = 60;
export const RECORDING_RETENTION_MS = RECORDING_RETENTION_DAYS * 86400000;
export interface RecordingRef { media_id: string; storage_key: string; mime_type: string; turn_number: number; sha256?: string }

export async function holdSubmittedRecordings(discovery: any, userId: string, refs: any[] = []) {
  await Promise.all(
    refs.map(async (ref) => {
      const held = await discovery?.callService('media', '/media/internal/submitted-recordings/hold', { method: 'POST', timeout: 10000,
        throwOnHttpError: true, body: { media_id: ref.media_id, user_id: userId } });
      if (!held) throw new ServiceUnavailableException('Không còn audio gốc khả dụng để chấm lại.');
    }),
  );
}

/** Persist only lightweight identity/evidence in AI results, never another audio copy. */
export function compactSpeakingInput(input: any): any {
  const result = { ...input };
  if (typeof result.audio_data === 'string') {
    const base64 = result.audio_data.replace(/^data:[^,]+,/, '').replace(/\s/g, '');
    result.audio_sha256 = createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex');
  }
  delete result.audio_data;
  if (Array.isArray(result.dialogue_turns_audio)) result.dialogue_turns_audio = result.dialogue_turns_audio.map(compactSpeakingInput);
  return result;
}

export async function archiveSubmittedInput(discovery: any, source: 'PRACTICE' | 'COURSE' | 'EXAM', userId: string,
  exerciseId: string, sourceId: string, input: any): Promise<{ input: any; refs: RecordingRef[] }> {
  const dialogue = Array.isArray(input.dialogue_turns_results) && input.dialogue_turns_results.length > 0;
  const rows = dialogue ? input.dialogue_turns_results : [{ ...input, turn_number: 0 }];
  const refs: RecordingRef[] = [];
  const result = { ...input };
  const processed = await Promise.all(
    rows.map(async (row: any) => {
      if (dialogue && (row.speaker === 'AI' || row.speaker === 'BOT')) {
        const bot = { ...row }; delete bot.audio_data;
        if (typeof bot.audio_url === 'string' && bot.audio_url.startsWith('data:')) delete bot.audio_url;
        return { row: bot, ref: null as RecordingRef | null };
      }
      if (dialogue && !row.audio_data && !row.audio_url && !row.recording_storage_key) {
        return { row, ref: null as RecordingRef | null };
      }
      const stored = await discovery.callService('media', '/media/internal/submitted-recordings/store', { method: 'POST', timeout: 30000,
        throwOnHttpError: true, body: { user_id: userId, exercise_id: exerciseId, source_service: source, source_id: sourceId,
          turn_number: row.turn_number || 0, audio_data: row.audio_data || (typeof row.audio_url === 'string' && row.audio_url.startsWith('data:audio/') ? row.audio_url : undefined),
          mime_type: row.mime_type || input.mime_type,
          existing_storage_key: normalizeToRelativePath(row.recording_storage_key || (row.audio_url && !row.audio_url.startsWith('data:') ? row.audio_url : undefined)) || undefined } });
      if (!stored?.media_id || !stored.storage_key) throw new ServiceUnavailableException('Chưa lưu được bản thu âm gốc. Nội dung được giữ để thử lại; chưa gọi AI.');
      const archived = { ...row, audio_url: stored.storage_key, recording_storage_key: stored.storage_key, recording_media_id: stored.media_id, mime_type: stored.mime_type };
      delete archived.audio_data;
      return { row: archived, ref: stored as RecordingRef };
    }),
  );
  const archivedRows: any[] = [];
  for (const item of processed) {
    archivedRows.push(item.row);
    if (item.ref) refs.push(item.ref);
  }
  if (!refs.length) throw new BadRequestException('Thiếu bản thu âm đã nộp');
  if (dialogue) {
    result.dialogue_turns_results = archivedRows;
    if (typeof result.audio_url === 'string' && result.audio_url.startsWith('data:')) delete result.audio_url;
  }
  else Object.assign(result, archivedRows[0]);
  delete result.audio_data;
  return { input: result, refs };
}

export async function hydrateSubmittedInput(discovery: any, userId: string, input: any, refs: RecordingRef[]): Promise<any> {
  return measureAiStage('AUDIO_RETRIEVAL', () => hydrateSubmittedInputRaw(discovery, userId, input, refs), 'MEDIA');
}
async function hydrateSubmittedInputRaw(discovery: any, userId: string, input: any, refs: RecordingRef[]): Promise<any> {
  const result = { ...input };
  const loaded = await Promise.all(
    refs.map(async (ref) => {
      const audio = await discovery.callService('media', '/media/internal/submitted-recordings/read', { method: 'POST', timeout: 20000,
        throwOnHttpError: true, body: { media_id: ref.media_id, user_id: userId } });
      if (!audio?.data) throw new ServiceUnavailableException('Không còn bản thu âm gốc để chấm lại.');
      return { ref, audio };
    }),
  );
  for (const { ref, audio } of loaded) {
    if (ref.turn_number === 0) { result.audio_data = audio.data; result.mime_type = audio.mime_type; }
    else result.dialogue_turns_results = (result.dialogue_turns_results || []).map((row: any) => row.turn_number === ref.turn_number ? { ...row, audio_data: audio.data, mime_type: audio.mime_type } : row);
  }
  return result;
}
