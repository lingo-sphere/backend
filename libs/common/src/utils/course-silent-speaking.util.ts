// Compatibility for existing course callers; all Speaking sources share one policy.
import { silentSpeakingResult } from './speaking-silence.util';
import type { SpeakingAudioQualityReport } from './speaking-audio-quality.util';
export { confirmedSilentSpeakingAudio as confirmedSilentCourseAudio } from './speaking-silence.util';

export function courseSilentSpeakingResult(task: Record<string, any>, report: SpeakingAudioQualityReport, audioSha256: string) {
  return silentSpeakingResult(task, [{ turn_number: 0, quality: report, sha256: audioSha256 }]);
}
