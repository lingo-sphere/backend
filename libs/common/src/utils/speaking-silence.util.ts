import { currentSpeakingTask } from './speaking-calibration.util';
import { SPEAKING_CRITERIA } from './speaking-criteria.constant';
import { controlledSpeaking, speakingRequirements } from './speaking-score-policy.util';
import type { SpeakingAudioQualityReport } from './speaking-audio-quality.util';

/** Silence is a submitted non-answer; decode failures and unclear speech are not silence. */
export function confirmedSilentSpeakingAudio(report?: SpeakingAudioQualityReport): boolean {
  return report?.usable === false && report.rejection_reason === 'SILENT_AUDIO' &&
    Number.isFinite(report.duration_seconds) && report.duration_seconds >= 0.25 &&
    report.speech_duration_seconds === 0 && report.active_speech_frames === 0 &&
    Number.isFinite(report.rms_dbfs) && report.rms_dbfs <= -50 && report.clipping_ratio < 0.35;
}

export interface SilentSpeakingRecording {
  turn_number: number;
  quality: SpeakingAudioQualityReport;
  sha256: string;
}

function assertSilentRecordings(task: Record<string, any>, recordings: SilentSpeakingRecording[]) {
  const dialogue = task.exercise_type === 'SHORT_DIALOGUE';
  const ids: number[] = dialogue
    ? (task.dialogue_scenario?.turns || []).filter(turn => turn.speaker === 'USER').map(turn => turn.turn_number)
    : [0];
  if (!ids.length || !Array.isArray(recordings) || recordings.length !== ids.length || new Set(recordings.map(row => row?.turn_number)).size !== ids.length ||
    recordings.some(row => !row || !ids.includes(row.turn_number) || !confirmedSilentSpeakingAudio(row.quality) || !/^[a-f\d]{64}$/.test(row.sha256))) {
    throw new Error('SPEAKING_SILENCE_EVIDENCE_INVALID');
  }
  return ids;
}

export function silentSpeakingResult(task: Record<string, any>, recordings: SilentSpeakingRecording[]) {
  const ids = assertSilentRecordings(task, recordings);
  const dialogue = task.exercise_type === 'SHORT_DIALOGUE';
  const controlled = controlledSpeaking(task.exercise_type);
  const criteria = Object.fromEntries(SPEAKING_CRITERIA.map(key => [key,
    controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) ? null : 0]));
  const reason = 'Bản ghi âm hợp lệ nhưng hoàn toàn im lặng, không có lời nói để thực hiện yêu cầu đề bài. Điểm Speaking: 0.';
  return {
    ...currentSpeakingTask({}), audio_evaluated: true, assessment_method: 'LOCAL_SILENCE_ANALYSIS',
    audio_quality: recordings[0].quality, audio_sha256: recordings[0].sha256, acoustic_provider_version: 'local-silence-v1',
    silent_recordings: recordings,
    speech_status: 'NO_SPEECH', transcript: '', overall_score: 0, raw_score: 0,
    criteria_scores: criteria,
    criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, { comment: reason, evidence: [] }])),
    acoustic_transcripts: ids.map(turn_number => ({ turn_number, audio_evaluated: true,
      speech_status: 'NO_SPEECH', transcript: '', reliable: true,
      pronunciation_observation: reason, fluency_observation: reason })),
    ...(dialogue ? { turn_evaluations: ids.map(turn_number => ({ turn_number,
      audio_evaluated: true, speech_status: 'NO_SPEECH', user_transcript: '',
      criteria_scores: { ...criteria },
      criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, { comment: reason, evidence: [] }])),
      goal_accomplished: 'NO', missing_content: ['Chưa thực hiện bài nói.'], feedback: reason,
    })) } : {}),
    goal_accomplished: 'NO', missing_content: ['Chưa thực hiện bài nói.'],
    task_assessment: { outcome: 'UNGRADABLE', reason,
      requirements: speakingRequirements(task).map(row => ({ requirement_id: row.id, status: 'MISSING', evidence: [] })) },
    detailed_feedback: reason, strengths: [], weaknesses: ['Không có lời nói trong bản thu.'],
    actionable_tips: ['Kiểm tra micro và nghe lại bản thu trước khi nộp bài ở lần tiếp theo.'],
    grammar_errors: [], vocabulary_errors: [], learning_issues: [],
    course_task_verification: { version: 'course-ai-first-v1', verified: true, method: 'LOCAL_SILENCE_ANALYSIS' },
  };
}

/** Validate the same local evidence in course, exam and practice results. */
export function assertSilentSpeakingEvidence(result: Record<string, any>, task: Record<string, any>) {
  const recordings = result.silent_recordings || [{ turn_number: 0, quality: result.audio_quality, sha256: result.audio_sha256 }];
  assertSilentRecordings(task, recordings);
  const controlled = controlledSpeaking(task.exercise_type);
  if (result.audio_evaluated !== true || result.acoustic_provider_version !== 'local-silence-v1' ||
    result.transcript !== '' || result.speech_status !== 'NO_SPEECH' || result.overall_score !== 0 || result.raw_score !== 0 ||
    SPEAKING_CRITERIA.some(key => result.criteria_scores?.[key] !== 0 &&
      !(controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) && result.criteria_scores?.[key] === null))) {
    throw new Error('SPEAKING_SILENCE_EVIDENCE_INVALID');
  }
}
