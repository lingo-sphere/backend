import { currentSpeakingTask, SPEAKING_CALIBRATED_GRADING_VERSION } from './speaking-calibration.util';
import { assessmentRubricSnapshot, rubricWeightedScore, restoredAssessmentRubric } from './assessment-rubric.util';
import { BadRequestException } from '@nestjs/common';
import { speakingProfile } from './speaking-grading.util';
import { WRITING_GRADING_VERSION, writingProfile } from './writing-grading.util';
import {
  applyWritingScorePolicy,
  bandForWritingScore,
  estimateWritingCefr,
  usesWritingTaskPolicy,
  validateWritingTaskAssessment,
  WritingTaskAssessment,
} from './writing-score-policy.util';
import { writingLengthFacts } from './writing-length.util';
import { controlledSpeaking, usesSpeakingTaskPolicy, speakingTaskWeights, speakingRequirements, validateSpeakingTaskAssessment, applySpeakingScorePolicy } from './speaking-score-policy.util';

export interface TeacherGradingInput { ungradable_reason?: string; reference_coverage?: number; criteria_scores: Record<string, number | null>; raw_score?: number; task_assessment?: WritingTaskAssessment; feedback_tags?: string[]; reviewed_ai_feedback?: Record<string, string>; teacher_notes?: string }
export function teacherRubric(skill: string, task: Record<string, any>, ai?: any) {
  const saved = ai && restoredAssessmentRubric(skill, task, ai);
  if (saved) return saved;
  if (skill === 'SPEAKING') task = currentSpeakingTask(task);
  if (skill === 'SPEAKING') speakingRequirements(task);
  else if (!task || !String(task.task_prompt || task.prompt_text_en || task.prompt_text || '').trim())
    throw new BadRequestException('Thiếu đề gốc đã lưu để chấm theo rubric');
  const standard = task.grading_standard || 'PRACTICAL';
  let profile: { max_score: number; version: string; applicable: readonly string[]; weights: Record<string, number>; bands: readonly string[] };
  if (skill === 'WRITING') profile = writingProfile({ ...task, grading_version: WRITING_GRADING_VERSION } as any);
  else if (skill === 'SPEAKING') {
    const base = speakingProfile(task.exercise_type, standard);
    const controlled = ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(task.exercise_type);
    const keys = ['pronunciation', 'fluency', 'grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness'];
    const weights = speakingTaskWeights(task);
    profile = { ...base, version: SPEAKING_CALIBRATED_GRADING_VERSION, weights,
      applicable: keys.filter(key => !(controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key))), bands: [] };
  } else throw new BadRequestException('Chỉ hỗ trợ rubric Nói/Viết');
  const rubric = assessmentRubricSnapshot(skill, skill === 'WRITING' ? { ...task, grading_version: profile.version } : task, profile);
  if (skill === 'SPEAKING' && controlledSpeaking(task.exercise_type) && ai?.criteria_scores?.naturalness != null)
    throw new BadRequestException('Bài đọc dùng quy tắc lịch sử khác; cần khôi phục rubric AI gốc trước khi đối chiếu');
  if (ai?.criteria_scores && rubric.aggregation === 'WEIGHTED' && typeof ai.score_policy?.pre_policy_score === 'number' &&
    rubricWeightedScore(rubric, ai.criteria_scores) !== ai.score_policy.pre_policy_score)
    throw new BadRequestException('Không tái lập được trọng số AI từ đề đã lưu; cần khôi phục rubric gốc');
  return rubric;
}

export function availableTeacherRubric(skill: string, task?: Record<string, any>, ai?: any) {
  try { return teacherRubric(skill, task, ai); } catch { return null; }
}
export function gradeByTeacher(skill: string, task: Record<string, any>, input: TeacherGradingInput, speakingEvidence: 'AI_TRANSCRIPT' | 'TEACHER_AUDIO_REVIEW' = 'TEACHER_AUDIO_REVIEW', frozenRubric?: ReturnType<typeof assessmentRubricSnapshot>) {
  if (frozenRubric) task = { ...task, ...frozenRubric.policy_context, grading_standard: frozenRubric.standard, exercise_type: frozenRubric.exercise_type };
  else if (skill === 'SPEAKING') task = currentSpeakingTask(task);
  const rubric = frozenRubric || teacherRubric(skill, task);
  task = { ...task, ...rubric.policy_context };
  if (rubric.task_policy?.requires_audio_failure_reason && input?.task_assessment?.outcome === 'UNGRADABLE') {
    if (!['TECHNICAL_AUDIO', 'EMPTY_OR_MEANINGLESS'].includes(input.ungradable_reason)) throw new BadRequestException('Chọn lý do không thể chấm bài nói');
    if (input.ungradable_reason === 'TECHNICAL_AUDIO') throw new BadRequestException('Audio lỗi kỹ thuật cần khôi phục/thu lại; không chốt 0 cho học viên');
  }
  const feedbackTags = input?.feedback_tags === undefined ? [] : input.feedback_tags;
  if (!Array.isArray(feedbackTags) || feedbackTags.length > rubric.quick_feedback.length ||
    new Set(feedbackTags).size !== feedbackTags.length ||
    feedbackTags.some(code => !rubric.quick_feedback.some(option => option.code === code)))
    throw new BadRequestException('Nhận định chọn nhanh không thuộc tiêu chí áp dụng của bài');
  if (input?.teacher_notes !== undefined && (typeof input.teacher_notes !== 'string' || input.teacher_notes.length > 5000)) throw new BadRequestException('Ghi chú giáo viên không hợp lệ');
  const reviewedAi = input?.reviewed_ai_feedback === undefined ? {} : input.reviewed_ai_feedback;
  if (!reviewedAi || typeof reviewedAi !== 'object' || Array.isArray(reviewedAi) || Object.entries(reviewedAi).some(([key, comment]) => !rubric.criteria.some(c => c.key === key && c.applicable) || typeof comment !== 'string' || !comment.trim() || comment.length > 3000))
    throw new BadRequestException('Nhận xét kiểm duyệt AI không thuộc tiêu chí áp dụng hoặc không hợp lệ');
  if (!input || !input.criteria_scores || typeof input.criteria_scores !== 'object' || Array.isArray(input.criteria_scores))
    throw new BadRequestException('Cần phiếu điểm từng tiêu chí của giáo viên');
  const scores: Record<string, number | null> = {};
  if (Object.keys(input.criteria_scores).some(key => !rubric.criteria.some(c => c.key === key)))
    throw new BadRequestException('Phiếu điểm chứa tiêu chí không thuộc rubric');
  for (const c of rubric.criteria) {
    const value = input.criteria_scores[c.key];
    if (c.applicable && (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100))
      throw new BadRequestException(`Cần điểm 0–100 cho tiêu chí ${c.label}`);
    if (!c.applicable && value != null) throw new BadRequestException(`Tiêu chí ${c.label} không áp dụng`);
    scores[c.key] = c.applicable ? value : null;
  }
  let raw = rubric.aggregation === 'HOLISTIC' ? input.raw_score
    : rubricWeightedScore(rubric, scores);
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > rubric.max_score || !Number.isInteger(raw))
    throw new BadRequestException(`Điểm tác vụ phải là số nguyên từ 0 đến ${rubric.max_score}`);
  const assessment = skill === 'WRITING' && usesWritingTaskPolicy(task)
    ? validateWritingTaskAssessment(input.task_assessment, task, scores.task_achievement, 1)
    : skill === 'SPEAKING' && usesSpeakingTaskPolicy(task) ? validateSpeakingTaskAssessment(input.task_assessment, task, scores.task_achievement, speakingEvidence, 1) : undefined;
  const writingDiagnostics =
    skill === 'WRITING' && typeof task.student_submission === 'string'
      ? writingLengthFacts(task as any)
      : undefined;
  const policy = assessment
    ? skill === 'WRITING'
      ? applyWritingScorePolicy(
          rubric.standard,
          task.exercise_type,
          raw,
          assessment,
          true,
          {
            ...(writingDiagnostics
              ? {
                  word_count: writingDiagnostics.word_count,
                  min_words: writingDiagnostics.min_words,
                  length_ratio: writingDiagnostics.length_ratio,
                  unique_word_ratio: writingDiagnostics.unique_word_ratio,
                  prompt_overlap_ratio: writingDiagnostics.prompt_overlap_ratio,
                  missing_keywords_count: writingDiagnostics.missing_keywords.length,
                }
              : {}),
            task_achievement: scores.task_achievement,
            grammatical_accuracy: scores.grammatical_accuracy,
            coherence: scores.coherence,
            register: scores.register,
          },
        )
      : applySpeakingScorePolicy(raw, rubric.standard, task, assessment, scores.task_achievement, undefined, true)
    : undefined;
  if (policy) raw = policy.final_score;
  const overallScore = rubric.standard === 'TOEIC' ? Math.round(raw / rubric.max_score * 100) : raw;
  const criteriaBands = Object.fromEntries(
    Object.entries(scores).map(([k, v]) => [k, typeof v === 'number' ? bandForWritingScore(v) : null]),
  );
  return { ...(input.teacher_notes !== undefined ? { teacher_notes: input.teacher_notes } : {}), reviewed_ai_feedback: reviewedAi, feedback_tags: feedbackTags, ...(assessment ? { task_assessment: assessment, score_policy: policy } : {}), raw_score: raw, max_score: rubric.max_score, overall_score: overallScore,
    ...(skill === 'WRITING' ? { criteria_bands: criteriaBands, estimated_cefr: estimateWritingCefr(task.writing_level || task.cefr_level, overallScore, scores) } : {}),
    criteria_scores: scores, rubric_snapshot: rubric };
}
