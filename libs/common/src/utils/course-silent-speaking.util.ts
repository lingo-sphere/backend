import { currentSpeakingTask } from './speaking-calibration.util';
import { SPEAKING_CRITERIA } from './speaking-criteria.constant';
import { controlledSpeaking, speakingRequirements } from './speaking-score-policy.util';
import type { SpeakingAudioQualityReport } from './speaking-audio-quality.util';

/** Silence is a submitted non-answer; decode failures and unclear speech are not silence. */
export function confirmedSilentCourseAudio(report?: SpeakingAudioQualityReport): boolean {
  return report?.usable === false && report.rejection_reason === 'SILENT_AUDIO' &&
    Number.isFinite(report.duration_seconds) && report.duration_seconds >= 0.25 &&
    report.speech_duration_seconds === 0 && report.active_speech_frames === 0 &&
    Number.isFinite(report.rms_dbfs) && report.rms_dbfs <= -50 && report.clipping_ratio < 0.35;
}

export function courseSilentSpeakingResult(task: Record<string, any>, report: SpeakingAudioQualityReport, audioSha256: string) {
  if (!confirmedSilentCourseAudio(report) || !/^[a-f\d]{64}$/.test(audioSha256)) throw new Error('COURSE_SILENCE_EVIDENCE_INVALID');
  const controlled = controlledSpeaking(task.exercise_type);
  const criteria = Object.fromEntries(SPEAKING_CRITERIA.map(key => [key,
    controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) ? null : 0]));
  const reason = 'Bản ghi âm hợp lệ nhưng hoàn toàn im lặng, không có lời nói để thực hiện yêu cầu đề bài. Điểm Speaking: 0.';
  return {
    ...currentSpeakingTask({}), audio_evaluated: true, assessment_method: 'LOCAL_SILENCE_ANALYSIS',
    audio_quality: report, audio_sha256: audioSha256, acoustic_provider_version: 'local-silence-v1',
    speech_status: 'NO_SPEECH', transcript: '', overall_score: 0, raw_score: 0,
    criteria_scores: criteria,
    criteria_feedback: Object.fromEntries(SPEAKING_CRITERIA.map(key => [key, { comment: reason, evidence: [] }])),
    acoustic_transcripts: [{ turn_number: 0, speech_status: 'NO_SPEECH', transcript: '', reliable: true }],
    goal_accomplished: 'NO', missing_content: ['Chưa thực hiện bài nói.'],
    task_assessment: { outcome: 'UNGRADABLE', reason,
      requirements: speakingRequirements(task).map(row => ({ requirement_id: row.id, status: 'MISSING', evidence: [] })) },
    detailed_feedback: reason, strengths: [], weaknesses: ['Không có lời nói trong bản thu.'],
    actionable_tips: ['Kiểm tra micro và nghe lại bản thu trước khi nộp bài ở lần kiểm tra tiếp theo.'],
    grammar_errors: [], vocabulary_errors: [], learning_issues: [],
    course_task_verification: { version: 'course-ai-first-v1', verified: true, method: 'LOCAL_SILENCE_ANALYSIS' },
  };
}
