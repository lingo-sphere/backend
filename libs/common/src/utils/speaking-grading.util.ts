// Tiện ích chuẩn hóa và xác thực điểm đánh giá bài tập Speaking
import { BadRequestException } from '@nestjs/common';
import { speakingTaskAssessment, applySpeakingScorePolicy, SPEAKING_TASK_POLICY } from './speaking-score-policy.util';
import { SPEAKING_CRITERIA, SPEAKING_TYPES } from './speaking-criteria.constant';
import { strictCourseGrading, assertCourseSpeakingEvidence } from './course-grading-evidence.util';
import { assertSpeakingCalibration, SPEAKING_PROMPT_VERSION, SPEAKING_CALIBRATED_GRADING_VERSION, spokenMeaningfulWords } from './speaking-calibration.util';
import { assessmentRubricSnapshot, rubricWeightedScore } from './assessment-rubric.util';
import { speakingTaskWeights } from './speaking-score-policy.util';
import { assertSilentSpeakingEvidence } from './speaking-silence.util';

export const SPEAKING_GRADING_VERSION = SPEAKING_CALIBRATED_GRADING_VERSION;
export { SPEAKING_CRITERIA, SPEAKING_TYPES };

export function speakingProfile(type: string, standard = 'PRACTICAL') {
  if (
    !SPEAKING_TYPES.includes(type as any) ||
    !['PRACTICAL', 'TOEIC'].includes(standard)
  )
    throw new BadRequestException(
      'Dạng bài hoặc chuẩn chấm Speaking không hợp lệ',
    );
  if (
    standard === 'TOEIC' &&
    ['REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING', 'SHORT_DIALOGUE'].includes(type)
  )
    throw new BadRequestException(
      'Dạng bài này dùng chuẩn luyện tập Practical',
    );
  return {
    type,
    standard,
    max_score:
      standard === 'TOEIC' ? (type === 'OPINION_RESPONSE' ? 5 : 3) : 100,
    version: SPEAKING_GRADING_VERSION,
  };
}

function normalizeSpeakingGoalRow(target: Record<string, any>) {
  if (!target || typeof target !== 'object') return;
  if (typeof target.goal_accomplished === 'boolean') {
    target.goal_accomplished = target.goal_accomplished ? 'YES' : 'NO';
  } else if (typeof target.goal_accomplished === 'string') {
    const upper = target.goal_accomplished.trim().toUpperCase();
    if (['YES', 'PARTIAL', 'NO', 'UNCERTAIN'].includes(upper)) {
      target.goal_accomplished = upper;
    }
  }
  if (typeof target.missing_content === 'string') {
    const trimmed = target.missing_content.trim();
    target.missing_content = trimmed ? [trimmed] : [];
  } else if (target.missing_content == null) {
    target.missing_content = [];
  }
  if (
    target.speech_status === 'NO_SPEECH' &&
    target.goal_accomplished === 'NO' &&
    Array.isArray(target.missing_content) &&
    target.missing_content.length === 0
  ) {
    target.missing_content = ['Không ghi nhận lời nói trong bản thu.'];
  }
}

function normalizeSpeakingSchemaQuirks(row: Record<string, any>) {
  if (
    row &&
    typeof row === 'object' &&
    row.audio_evaluated === false &&
    String(row.speech_status || '').trim().toUpperCase() === 'NO_SPEECH' &&
    typeof row.transcript === 'string' &&
    row.transcript.trim() === '' &&
    row.overall_score === 0 &&
    (row.raw_score === undefined || row.raw_score === 0) &&
    row.criteria_scores &&
    typeof row.criteria_scores === 'object' &&
    Object.values(row.criteria_scores).every((v) => v === 0 || v === null)
  ) {
    // Valid audio that contained no speech was still evaluated; avoid infinite retries on NO_SPEECH.
    row.audio_evaluated = true;
  }
  normalizeSpeakingGoalRow(row);
  if (Array.isArray(row.turn_evaluations)) {
    for (const turn of row.turn_evaluations) {
      if (turn && typeof turn === 'object') normalizeSpeakingGoalRow(turn);
    }
  }
  if (row.task_assessment && Array.isArray(row.task_assessment.requirements)) {
    for (const req of row.task_assessment.requirements) {
      if (!req || typeof req !== 'object') continue;
      if (typeof req.evidence === 'string') {
        const trimmed = req.evidence.trim();
        req.evidence = trimmed ? [trimmed] : [];
      } else if (req.evidence == null) {
        req.evidence = [];
      }
    }
  }
}

export function validatedSpeakingResult(
  value: unknown,
  type: string,
  standard = 'PRACTICAL',
  task: Record<string, any> = {},
) {
  const profile = speakingProfile(type, standard);
  const row = value as Record<string, any>;
  const invalid = () => {
    throw new Error('Kết quả chấm Speaking không hợp lệ');
  };
  if (!row || typeof row !== 'object') return invalid();
  normalizeSpeakingSchemaQuirks(row);
  if (row.audio_evaluated !== true) return invalid();
  if (row.assessment_method === 'LOCAL_SILENCE_ANALYSIS') assertSilentSpeakingEvidence(row, { ...task, exercise_type: type });
  if (strictCourseGrading(task)) assertCourseSpeakingEvidence(row, task);
  const languageIssues = assertSpeakingCalibration(row, { ...task, exercise_type: type });
  const score = standard === 'TOEIC' ? row.raw_score : row.overall_score;
  if (
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > profile.max_score ||
    (standard === 'TOEIC' && !Number.isInteger(score))
  )
    return invalid();
  if (
    typeof row.detailed_feedback !== 'string' ||
    !row.detailed_feedback.trim() ||
    typeof row.transcript !== 'string'
  )
    return invalid();
  const criteria = row.criteria_scores;
  const controlled = [
    'READ_ALOUD',
    'REPEAT_AFTER_AUDIO',
    'SHADOW_SPEAKING',
  ].includes(type);
  if (
    !criteria ||
    SPEAKING_CRITERIA.some((key) => {
      if (
        controlled &&
        ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) &&
        criteria[key] === null
      )
        return false;
      return (
        typeof criteria[key] !== 'number' ||
        !Number.isFinite(criteria[key]) ||
        criteria[key] < 0 ||
        criteria[key] > 100
      );
    })
  )
    return invalid();
  if (row.criteria_feedback !== undefined) {
    if (
      !row.criteria_feedback ||
      typeof row.criteria_feedback !== 'object' ||
      SPEAKING_CRITERIA.some((key) => {
        const detail = row.criteria_feedback[key];
        return (
          !detail ||
          typeof detail.comment !== 'string' ||
          !Array.isArray(detail.evidence) ||
          detail.evidence.some((item: unknown) => typeof item !== 'string')
        );
      })
    )
      return invalid();
  }
  for (const key of ['strengths', 'weaknesses', 'actionable_tips']) {
    if (
      !Array.isArray(row[key]) ||
      row[key].some((item: unknown) => typeof item !== 'string')
    )
      return invalid();
  }
  const assessment = speakingTaskAssessment(row, { ...task, exercise_type: type });
  const rubricSnapshot = assessmentRubricSnapshot('SPEAKING', { ...task, exercise_type: type, grading_standard: standard,
    grading_version: SPEAKING_GRADING_VERSION, task_policy_version: SPEAKING_TASK_POLICY }, {
    ...profile, weights: speakingTaskWeights({ ...task, exercise_type: type }), bands: [],
    applicable: SPEAKING_CRITERIA.filter(key => !(controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key))),
  });
  const baseScore = standard === 'PRACTICAL' ? rubricWeightedScore(rubricSnapshot, criteria) : score;
  const grammarErrors = languageIssues ? languageIssues.filter(i => i.kind === 'GRAMMAR') : Array.isArray(row.grammar_errors) ? row.grammar_errors : [];
  const vocabErrors = languageIssues ? languageIssues.filter(i => i.kind === 'VOCABULARY') : Array.isArray(row.vocabulary_errors) ? row.vocabulary_errors : [];
  const turnAchievements = Array.isArray(row.turn_evaluations)
    ? row.turn_evaluations.map((t: any) => Number(t?.criteria_scores?.task_achievement)).filter(Number.isFinite)
    : undefined;
  const spokenCount = spokenMeaningfulWords(String(row.transcript || '')).length;
  const policy = applySpeakingScorePolicy(
    baseScore,
    standard,
    { ...task, exercise_type: type },
    assessment,
    criteria.task_achievement,
    {
      transcript: String(row.transcript || ''),
      spoken_word_count: spokenCount,
      avg_turn_words: Array.isArray(row.turn_evaluations) && row.turn_evaluations.length ? spokenCount / row.turn_evaluations.length : undefined,
      grammar_error_count: grammarErrors.length,
      vocabulary_error_count: vocabErrors.length,
      turn_achievements: turnAchievements,
      grammatical_accuracy: criteria.grammatical_accuracy,
      lexical_resource: criteria.lexical_resource,
      naturalness: criteria.naturalness,
    },
    false,
  );
  const finalScore = policy.final_score;
  return {
    ...row,
    ...(languageIssues ? {
      grammar_errors: languageIssues.filter(i => i.kind === 'GRAMMAR'),
      vocabulary_errors: languageIssues.filter(i => i.kind === 'VOCABULARY'),
      learning_issues: [...(Array.isArray(row.learning_issues) ? row.learning_issues.filter(i => i.kind === 'PRONUNCIATION') : []), ...languageIssues],
    } : {}),
    task_assessment: assessment, score_policy: policy, task_policy_version: SPEAKING_TASK_POLICY,
    rubric_snapshot: rubricSnapshot,
    speaking_prompt_version: SPEAKING_PROMPT_VERSION,
    grading_version: SPEAKING_GRADING_VERSION,
    grading_standard: standard,
    exercise_type: type,
    raw_score: finalScore,
    max_score: profile.max_score,
    overall_score:
      standard === 'TOEIC'
        ? Math.round((finalScore / profile.max_score) * 100)
        : finalScore,
    criteria_scores: Object.fromEntries(
      SPEAKING_CRITERIA.map((key) => [key, criteria[key]]),
    ) as Record<(typeof SPEAKING_CRITERIA)[number], number | null>,
    detailed_feedback: row.detailed_feedback as string,
    transcript: row.transcript as string,
  };
}

export const SPEAKING_UNAVAILABLE_MESSAGE =
  'Chưa chấm được bài nói. Bản ghi âm vẫn được giữ để thử lại; bài chưa được ghi nhận điểm.';
export const SPEAKING_QUOTA_EXCEEDED_MESSAGE =
  'Bạn đã hết lượt chấm Luyện nói gói Miễn phí hôm nay. Bản ghi âm vẫn được lưu — lượt được làm mới lúc 0 giờ Việt Nam ngày mai hoặc bạn có thể nâng cấp VIP để chấm AI không giới hạn.';
export const SPEAKING_ACCESS_DENIED_MESSAGE =
  'Tài khoản chưa được phép chấm bài bằng AI. Bản ghi âm vẫn được lưu; hãy kiểm tra quyền sử dụng AI.';
