import { confirmedSilentCourseAudio } from './course-silent-speaking.util';

export const COURSE_GRADING_POLICY = 'course-evidence-v1';
export const strictCourseGrading = (task: Record<string, any>) =>
  task?.course_grading_policy === COURSE_GRADING_POLICY;

/** Uncertain recognition requires another AI evidence pass, not an invented failing grade. */
export function assertCourseAcoustics(
  rows: any[],
  expectedTurns: number[] = [0],
) {
  if (
    !Array.isArray(rows) ||
    rows.length !== expectedTurns.length ||
    new Set(rows.map((row) => row?.turn_number)).size !== expectedTurns.length
  )
    throw new Error('COURSE_AZURE_EVIDENCE_REQUIRED');
  for (const row of rows) {
    const a = row?.assessment;
    if (
      !expectedTurns.includes(row?.turn_number) ||
      a?.provider !== 'AZURE_SPEECH' ||
      a.version !== 'azure-speaking-v1' ||
      !a.result_ids?.length ||
      !['SPEECH', 'NO_SPEECH'].includes(a.speech_status)
    )
      throw new Error('COURSE_AZURE_EVIDENCE_REQUIRED');
    if (
      ![a.accuracy, a.fluency].every(
        (value) =>
          typeof value === 'number' &&
          Number.isFinite(value) &&
          value >= 0 &&
          value <= 100,
      )
    )
      throw new Error('COURSE_AZURE_EVIDENCE_REQUIRED');
    if (
      a.speech_status === 'SPEECH' &&
      (typeof a.confidence !== 'number' ||
        !Number.isFinite(a.confidence) ||
        a.confidence < 0.5 ||
        a.confidence > 1 ||
        !a.transcript?.trim() ||
        !a.words?.length)
    )
      throw new Error('COURSE_AUDIO_REVIEW_REQUIRED');
    if (
      a.speech_status === 'NO_SPEECH' &&
      (a.accuracy !== 0 ||
        a.fluency !== 0 ||
        a.transcript?.trim() ||
        a.words?.length)
    )
      throw new Error('COURSE_AZURE_EVIDENCE_REQUIRED');
  }
}

export function assertCourseSpeakingEvidence(
  result: Record<string, any>,
  task: Record<string, any>,
) {
  if (result.assessment_method === 'MULTIMODAL_AUDIO') {
    if (result.audio_evaluated !== true || result.acoustic_provider_version !== 'multimodal-audio-v1' ||
      !/^[a-f\d]{64}$/.test(result.audio_sha256 || '') ||
      result.course_task_verification?.verified !== true || result.course_task_verification?.method !== 'MULTIMODAL_AUDIO')
      throw new Error('COURSE_AUDIO_EVIDENCE_INVALID');
    return;
  }
  if (result.assessment_method === 'LOCAL_SILENCE_ANALYSIS') {
    if (!confirmedSilentCourseAudio(result.audio_quality) || !/^[a-f\d]{64}$/.test(result.audio_sha256 || '') ||
      result.transcript !== '' || result.speech_status !== 'NO_SPEECH' ||
      result.overall_score !== 0 || result.raw_score !== 0 ||
      !Object.values(result.criteria_scores || {}).every(score => score === 0 || score === null))
      throw new Error('COURSE_SILENCE_EVIDENCE_INVALID');
    return;
  }
  const turns =
    task.exercise_type === 'SHORT_DIALOGUE'
      ? (task.dialogue_scenario?.turns || [])
          .filter((t) => t.speaker === 'USER')
          .map((t) => t.turn_number)
      : [0];
  if (result.acoustic_provider_version !== 'azure-speaking-v1')
    throw new Error('COURSE_AZURE_EVIDENCE_REQUIRED');
  assertCourseAcoustics(result.azure_assessments, turns);
  if (
    ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(
      task.exercise_type,
    )
  ) {
    const coverage = result.azure_assessments[0].assessment.completeness;
    if (
      typeof coverage !== 'number' ||
      !Number.isFinite(coverage) ||
      coverage < 0 ||
      coverage > 100 ||
      result.criteria_scores?.task_achievement !== coverage
    )
      throw new Error('COURSE_ACOUSTIC_SCORE_MISMATCH');
  }
  for (const [key, measured] of [
    ['pronunciation', 'accuracy'],
    ['fluency', 'fluency'],
  ]) {
    const expected =
      result.azure_assessments.reduce(
        (sum, row) => sum + row.assessment[measured],
        0,
      ) / turns.length;
    if (
      Math.abs(result.criteria_scores?.[key] - expected) > 0.011 ||
      typeof result.criteria_scores?.[key] !== 'number'
    )
      throw new Error('COURSE_ACOUSTIC_SCORE_MISMATCH');
  }
}
