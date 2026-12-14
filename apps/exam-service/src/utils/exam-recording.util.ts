import { createHash } from 'crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import { archiveSubmittedInput, hydrateSubmittedInput, RecordingRef } from '@libs/common/src/utils/submitted-recording.util';
import { speakingAudio } from '@libs/common/src/utils/speaking-audio.util';
import { normalizeToRelativePath } from '@libs/common/src/utils/file-path.util';

export interface ArchivedExamAnswer { question_id: string; selected_option?: string; question_number?: number;
  recording_media_id?: string; recording_storage_key?: string; recording_sha256?: string }
export const isStoredExamAudio = (raw: string) => /^users\/[\w-]+\/speaking\/(?:recordings\/.+\/exam\/[\w-]+\/turn_\d+|exam\/[\w-]+\/[^/]+)\.(webm|wav|mp3|m4a|ogg|aac)$/.test(normalizeToRelativePath(raw));
async function resolve(discovery: any, userId: string, key: string): Promise<RecordingRef> {
  const ref = await discovery.callService('media', '/media/internal/submitted-recordings/resolve', {
    method: 'POST', timeout: 30000, throwOnHttpError: true, body: { user_id: userId, storage_key: normalizeToRelativePath(key), source_service: 'EXAM' },
  });
  if (!ref?.media_id || !ref.storage_key) throw new ServiceUnavailableException('Bản thu Exam chưa được media xác nhận');
  return ref;
}
export async function archiveExamAnswers(discovery: any, attemptId: string, userId: string, answers: ArchivedExamAnswer[]) {
  const output: ArchivedExamAnswer[] = [];
  for (let start = 0; start < answers.length; start += 3) {
    output.push(...await Promise.all(answers.slice(start, start + 3).map(async answer => {
      const value = answer.selected_option?.trim() || ''; let ref: RecordingRef;
      if (/^data:audio\//i.test(value)) {
        const audio = speakingAudio({ audio_data: value });
        const hash = createHash('sha256').update(audio.buffer).digest('hex');
        const request = createHash('sha256').update(`${attemptId}\n${answer.question_id}\n${hash}`).digest('hex');
        const stored = await archiveSubmittedInput(discovery, 'EXAM', userId, answer.question_id, request, { audio_data: value, mime_type: audio.mime });
        ref = stored.refs[0];
      } else if (isStoredExamAudio(value)) ref = await resolve(discovery, userId, value);
      else return { ...answer };
      return { ...answer, selected_option: ref.storage_key, recording_media_id: ref.media_id,
        recording_storage_key: ref.storage_key, recording_sha256: ref.sha256 };
    })));
  }
  return output;
}
export async function loadExamAudio(discovery: any, userId: string, value: string) {
  if (!isStoredExamAudio(value)) { const raw = speakingAudio({ audio_data: value }); return { data: raw.base64, mime: raw.mime, refs: [] as RecordingRef[] }; }
  const ref = await resolve(discovery, userId, value);
  const hydrated = await hydrateSubmittedInput(discovery, userId, {}, [ref]);
  return { data: hydrated.audio_data as string, mime: hydrated.mime_type as string, refs: [ref] };
}
