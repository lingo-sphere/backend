import { BadRequestException } from '@nestjs/common';
import { teacherFeedbackOptions } from './teacher-feedback.util';
import {
  usesWritingTaskPolicy,
  WRITING_BAND_RANGES,
  WRITING_SCORE_POLICY,
  writingRequirements,
} from './writing-score-policy.util';
import { controlledSpeaking, usesSpeakingTaskPolicy, speakingRequirements } from './speaking-score-policy.util';

export interface AssessmentProfile {
  max_score: number; version: string; applicable: readonly string[];
  weights: Record<string, number>; bands: readonly string[]; rubric_policy?: string;
}

const labels: Record<string, string> = {
  task_achievement: 'Đáp ứng yêu cầu đề', grammatical_accuracy: 'Ngữ pháp', lexical_resource: 'Từ vựng',
  coherence: 'Mạch lạc và liên kết', naturalness: 'Diễn đạt tự nhiên', register: 'Văn phong',
  pronunciation: 'Phát âm', fluency: 'Độ trôi chảy',
};
const guidance: Record<string, string> = {
  task_achievement: 'Kiểm tra từng yêu cầu của đề, mức liên quan, ý chính và ví dụ; không hạ mọi tiêu chí ngôn ngữ chỉ vì lạc đề.',
  grammatical_accuracy: 'Đối chiếu cấu trúc câu, thì, hòa hợp, trật tự từ; chỉ rõ lỗi và mức ảnh hưởng đến nghĩa.',
  lexical_resource: 'Đánh giá dùng từ đúng nghĩa/ngữ cảnh, độ đa dạng và khả năng diễn đạt; dẫn từ/cụm từ trong bài.',
  coherence: 'Đánh giá trình tự ý, quan hệ giữa các câu, từ nối và mức dễ theo dõi.',
  naturalness: 'Đánh giá cụm từ, kết hợp từ và cách diễn đạt tự nhiên trong ngữ cảnh.',
  register: 'Đánh giá giọng văn, mức trang trọng và cách xưng hô phù hợp người nhận/mục đích.',
  pronunciation: 'Nghe audio gốc: độ rõ âm, trọng âm và mức người nghe hiểu được; không suy ra lỗi phát âm từ transcript.',
  fluency: 'Nghe audio gốc: tốc độ phù hợp, nhịp nói, ngắt nghỉ và sự gián đoạn; không chấm từ transcript.',
};
export function assessmentRubricSnapshot(skill: string, task: Record<string, any>, profile: AssessmentProfile) {
  const standard = task.grading_standard || 'PRACTICAL';
  const sum = Object.values(profile.weights).reduce((a, b) => a + b, 0);
  return {
    ...(skill === 'WRITING' && usesWritingTaskPolicy(task) ? {
      task_policy: {
        version: WRITING_SCORE_POLICY,
        requirements: writingRequirements(task),
        partial_caps_enabled: true,
      },
      band_scale: WRITING_BAND_RANGES,
    } : {}),
    ...(skill === 'SPEAKING' && usesSpeakingTaskPolicy(task) ? { task_policy: { version: task.task_policy_version, requirements: speakingRequirements(task), partial_caps_enabled: true,
        requires_audio_failure_reason: true,
        coverage_mode: controlledSpeaking(task.exercise_type) ? 'REFERENCE_COVERAGE' : task.exercise_type === 'SHORT_DIALOGUE' ? 'TURN_COVERAGE' : null,
        coverage_available: !controlledSpeaking(task.exercise_type) || Boolean(task.reference_text || task.source_text || task.task_prompt || task.prompt_text_en || task.prompt_text) } } : {}),
    version: `assessment-rubric-v1:${profile.version}`, skill, standard, exercise_type: task.exercise_type,
    scoring_weights: { ...profile.weights },
    // Keep the original Writing profile fields readable by existing consumers.
    weights: { ...profile.weights }, applicable: [...profile.applicable], type: task.exercise_type,
    ...(profile.rubric_policy ? { rubric_policy: profile.rubric_policy } : {}),
    policy_context: { grading_version: task.grading_version, task_policy_version: task.task_policy_version, course_grading_policy: task.course_grading_policy },
    quick_feedback: teacherFeedbackOptions(profile.applicable),
    max_score: profile.max_score, aggregation: standard === 'TOEIC' ? 'HOLISTIC' : 'WEIGHTED',
    description: standard === 'TOEIC'
      ? 'Chọn điểm tác vụ theo mô tả mức điểm; điểm tiêu chí 0–100 là chẩn đoán riêng, không dùng để tính điểm tác vụ hay điểm thi TOEIC chính thức.'
      : 'Chấm từng tiêu chí 0–100 theo thang 7 dải chống lạm phát (B0: 0; B1: 1–39; B2: 40–54; B3: 55–69; B4: 70–79; B5: 80–89; B6: 90–100). Hệ thống tính tổng theo trọng số đề và áp dụng thang trần xác định writing-task-gate-v2; đây không phải điểm chứng chỉ chính thức.' + (skill === 'WRITING' && usesWritingTaskPolicy(task) ? ' Bài lệch đề/không có nội dung nhận 0; bài thiếu độ dài, chép đề, nhiều lỗi ngữ pháp, mâu thuẫn ảnh/lập trường, sai giọng văn email hoặc PARTIAL bị áp trần tương ứng (25/39/49/65/75/79) có nén mượt.' : ''),
    criteria: Object.keys(profile.weights).map(key => ({ key, label: labels[key] || key,
      applicable: profile.applicable.includes(key), weight: sum ? profile.weights[key] / sum * 100 : 0,
      guidance: skill === 'SPEAKING' && controlledSpeaking(task.exercise_type) && key === 'task_achievement'
        ? 'Đối chiếu bản thu với văn bản gốc; điểm này là tỷ lệ hoàn thành văn bản (0–100), đồng thời là trần điểm bài.'
        : guidance[key] || 'Đối chiếu bài làm gốc và ghi dẫn chứng trong nhận xét.',
    })),
    bands: profile.bands.length ? [...profile.bands] : standard === 'TOEIC'
      ? profile.max_score === 5 ? [
        '0: Không có câu trả lời có nghĩa hoặc không liên quan tác vụ.',
        '1: Ý kiến khó hiểu, hầu như không có lý do hỗ trợ.',
        '2: Có ý kiến nhưng phát triển hạn chế; lỗi cản trở hiểu đáng kể.',
        '3: Ý kiến và lý do cơ bản rõ; triển khai hoặc diễn đạt còn thiếu nhất quán.',
        '4: Trả lời rõ, có lý do/ví dụ phù hợp; lỗi nhỏ ít cản trở hiểu.',
        '5: Trả lời đầy đủ, phát triển tốt, mạch lạc và dễ hiểu xuyên suốt.',
      ] : [
        '0: Không có câu trả lời có nghĩa hoặc không thực hiện tác vụ.',
        '1: Thực hiện hạn chế; nhiều chỗ khó hiểu hoặc thiếu nội dung quan trọng.',
        '2: Thực hiện phần lớn tác vụ; còn lỗi/gián đoạn nhưng ý chính hiểu được.',
        '3: Hoàn thành tác vụ rõ ràng; lời nói dễ hiểu và phù hợp yêu cầu.',
      ] : [],
  };
}
/** Preserve original units to avoid an extra floating-point normalization at rounding boundaries. */
export function rubricWeightedScore(rubric: ReturnType<typeof assessmentRubricSnapshot>, scores: Record<string, number | null>) {
  const weights = rubric.scoring_weights;
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (!Number.isFinite(sum) || sum <= 0) throw new BadRequestException('Rubric không có trọng số áp dụng');
  return Math.round(Object.entries(weights).reduce((total, [key, weight]) => total + Number(scores[key] || 0) * weight, 0) / sum);
}

/** Restore only persisted rule metadata, never model scores or feedback. */
export function restoredAssessmentRubric(skill: string, task: Record<string, any>, ai: any = {}) {
  const saved = ai.rubric_snapshot;
  if (skill === 'WRITING' && saved?.weights && Array.isArray(saved.applicable) && /^writing-v[234]$/.test(saved.version)) {
    if (saved.type !== task.exercise_type || !['PRACTICAL', 'TOEIC'].includes(saved.standard))
      throw new BadRequestException('Rubric Writing lịch sử không khớp bài nộp');
    return assessmentRubricSnapshot(skill, { ...task, grading_version: 'writing-v4', grading_standard: saved.standard,
      partial_caps_enabled: true,
      ...(ai.score_policy?.partial_caps_enabled ? { course_grading_policy: 'course-evidence-v1' } : {}) }, { ...saved, version: 'writing-v4' });
  }
  if (saved?.version?.startsWith('assessment-rubric-v1:')) {
    if (saved.skill !== skill || saved.exercise_type !== task.exercise_type ||
      !['PRACTICAL', 'TOEIC'].includes(saved.standard) || !saved.scoring_weights || !Array.isArray(saved.criteria))
      throw new BadRequestException('Rubric snapshot không khớp bài nộp');
    const context = saved.policy_context || {};
    const frozenTask = { ...task, grading_standard: saved.standard,
      grading_version: skill === 'WRITING' ? 'writing-v4' : context.grading_version,
      task_policy_version: context.task_policy_version, course_grading_policy: context.course_grading_policy,
      ...(skill === 'WRITING' ? { partial_caps_enabled: true } : typeof saved.task_policy?.partial_caps_enabled === 'boolean' ? { partial_caps_enabled: saved.task_policy.partial_caps_enabled } : {}) };
    const profile = { max_score: saved.max_score, version: saved.version.slice('assessment-rubric-v1:'.length),
      weights: Object.fromEntries(saved.criteria.map((c: any) => [c.key, saved.scoring_weights[c.key]])),
      applicable: saved.criteria.filter((c: any) => c.applicable).map((c: any) => c.key), bands: saved.bands || [], rubric_policy: saved.rubric_policy };
    if (Object.values(profile.weights).some(w => typeof w !== 'number' || !Number.isFinite(w) || w < 0) ||
      !Object.values(profile.weights).some(w => Number(w) > 0)) throw new BadRequestException('Trọng số snapshot không hợp lệ');
    // Rebuild an allowlisted document. Never spread a model or submission payload into the form.
    const rubric = assessmentRubricSnapshot(skill, frozenTask, profile as any);
    if (JSON.stringify(rubric.task_policy?.requirements) !== JSON.stringify(saved.task_policy?.requirements))
      throw new BadRequestException('Yêu cầu đề gốc không còn khớp rubric snapshot');
    return rubric;
  }
  return null;
}
