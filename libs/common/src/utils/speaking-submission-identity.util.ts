import { isDeepStrictEqual } from 'util';
import { compactSpeakingInput } from './submitted-recording.util';

/** Identity is the frozen task and original audio, not derived STT or grader versions. */
export function speakingSubmissionIdentity(input: Record<string, any>) {
  const identity = compactSpeakingInput(input);
  for (const field of ['audio_recordings', 'course_grading_policy', 'speaking_prompt_version',
    'task_policy_version', 'grading_version', 'audio_transcription', 'student_submission']) delete identity[field];
  return JSON.parse(JSON.stringify(identity));
}

/** Field names only: callers must never log recordings, transcripts, or task content. */
export function changedSpeakingSubmissionFields(previous: Record<string, any>, current: Record<string, any>): string[] {
  const before = speakingSubmissionIdentity(previous), after = speakingSubmissionIdentity(current);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(key => !isDeepStrictEqual(before[key], after[key])).sort();
}
