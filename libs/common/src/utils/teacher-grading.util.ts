import { teacherFeedbackOptions } from './teacher-feedback.util';
import { BadRequestException } from '@nestjs/common';
import { speakingProfile } from './speaking-grading.util';
import { writingProfile } from './writing-grading.util';
import { applyWritingScorePolicy, usesWritingTaskPolicy, validateWritingTaskAssessment, writingRequirements, WritingTaskAssessment } from './writing-score-policy.util';
import { usesSpeakingTaskPolicy, speakingTaskWeights, speakingRequirements, validateSpeakingTaskAssessment, applySpeakingScorePolicy, speakingWeightedScore } from './speaking-score-policy.util';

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
export interface TeacherGradingInput { criteria_scores: Record<string, number | null>; raw_score?: number; task_assessment?: WritingTaskAssessment; feedback_tags?: string[]; reviewed_ai_feedback?: Record<string, string>; teacher_notes?: string }
export function teacherRubric(skill: string, task: Record<string, any>) {
  if (!task || !String(task.task_prompt || task.prompt_text_en || task.prompt_text || '').trim())
    throw new BadRequestException('Thiếu đề gốc đã lưu để chấm theo rubric');
  const standard = task.grading_standard || 'PRACTICAL';
  let profile: { max_score: number; version: string; applicable: readonly string[]; weights: Record<string, number>; bands: readonly string[] };
  if (skill === 'WRITING') profile = writingProfile({ ...task, grading_version: task.grading_version || 'writing-v2' } as any);
  else if (skill === 'SPEAKING') {
    const base = speakingProfile(task.exercise_type, standard);
    const controlled = ['READ_ALOUD', 'REPEAT_AFTER_AUDIO', 'SHADOW_SPEAKING'].includes(task.exercise_type);
    const keys = ['pronunciation', 'fluency', 'grammatical_accuracy', 'lexical_resource', 'task_achievement', usesSpeakingTaskPolicy(task) ? 'naturalness' : 'coherence'];
    const aliases = ['pronunciation', 'fluency', 'grammar', 'vocabulary', 'content', 'coherence'];
    const defaults = controlled ? [50, 30, 0, 0, 20, 0] : [25, 20, 15, 15, 20, 5];
    const configured = aliases.map(key => task.rubric?.[key] ?? 0);
    if (configured.some(value => typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100))
      throw new BadRequestException('Trọng số rubric Speaking không hợp lệ');
    const weights = usesSpeakingTaskPolicy(task) ? speakingTaskWeights(task) : Object.fromEntries(keys.map((key, index) => [key, configured.some(Boolean) ? configured[index] : defaults[index]]));
    profile = { ...base, ...(usesSpeakingTaskPolicy(task) ? { version: 'speaking-v3' } : {}), weights, applicable: usesSpeakingTaskPolicy(task) ? keys.filter(key => !(controlled && ['grammatical_accuracy', 'lexical_resource'].includes(key))) : keys.filter(key => weights[key] > 0), bands: [] };
  } else throw new BadRequestException('Chỉ hỗ trợ rubric Nói/Viết');
  const sum = Object.values(profile.weights).reduce((a, b) => a + b, 0);
  return {
    ...(skill === 'WRITING' && usesWritingTaskPolicy(task) ? {
      task_policy: { version: 'writing-task-gate-v1', requirements: writingRequirements(task), partial_caps_enabled: task.course_grading_policy === 'course-evidence-v1' },
    } : {}),
    ...(skill === 'SPEAKING' && usesSpeakingTaskPolicy(task) ? { task_policy: { version: task.task_policy_version, requirements: speakingRequirements(task), partial_caps_enabled: true } } : {}),
    version: `teacher-rubric-v1:${profile.version}`, standard, exercise_type: task.exercise_type,
    quick_feedback: teacherFeedbackOptions(profile.applicable),
    max_score: profile.max_score, aggregation: standard === 'TOEIC' ? 'HOLISTIC' : 'WEIGHTED',
    description: standard === 'TOEIC'
      ? 'Chọn điểm tác vụ theo mô tả mức điểm; điểm tiêu chí 0–100 là chẩn đoán riêng, không dùng để tính điểm tác vụ hay điểm thi TOEIC chính thức.'
      : 'Chấm từng tiêu chí 0–100 theo bài gốc. Mốc tham khảo nội bộ: 0 không đáp ứng; 1–39 hạn chế nghiêm trọng; 40–59 đáp ứng một phần; 60–79 phần lớn đạt; 80–100 đạt tốt. Hệ thống tính tổng theo trọng số đề; đây không phải thang điểm chứng chỉ.' + (skill === 'WRITING' && usesWritingTaskPolicy(task) ? ' Bài hoàn toàn lệch đề hoặc không có nội dung có thể chấm nhận điểm cuối 0; điểm ngôn ngữ vẫn giữ để hướng dẫn học.' : ''),
    criteria: Object.keys(profile.weights).map(key => ({ key, label: labels[key] || key,
      applicable: profile.applicable.includes(key), weight: sum ? profile.weights[key] / sum * 100 : 0,
      guidance: guidance[key] || 'Đối chiếu bài làm gốc và ghi dẫn chứng trong nhận xét.',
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
export function availableTeacherRubric(skill: string, task?: Record<string, any>) {
  try { return teacherRubric(skill, task); } catch { return null; }
}
export function gradeByTeacher(skill: string, task: Record<string, any>, input: TeacherGradingInput, speakingEvidence: 'AI_TRANSCRIPT' | 'TEACHER_AUDIO_REVIEW' = 'TEACHER_AUDIO_REVIEW') {
  const rubric = teacherRubric(skill, task);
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
    : Math.round(rubric.criteria.reduce((total, c) => total + (c.applicable ? Number(scores[c.key]) * c.weight : 0), 0) / rubric.criteria.reduce((total, c) => total + c.weight, 0));
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > rubric.max_score || !Number.isInteger(raw))
    throw new BadRequestException(`Điểm tác vụ phải là số nguyên từ 0 đến ${rubric.max_score}`);
  const assessment = skill === 'WRITING' && usesWritingTaskPolicy(task)
    ? validateWritingTaskAssessment(input.task_assessment, task, scores.task_achievement)
    : skill === 'SPEAKING' && usesSpeakingTaskPolicy(task) ? validateSpeakingTaskAssessment(input.task_assessment, task, scores.task_achievement, speakingEvidence) : undefined;
  if (skill === 'SPEAKING' && usesSpeakingTaskPolicy(task) && rubric.standard === 'PRACTICAL') raw = speakingWeightedScore(scores, task);
  const policy = assessment ? skill === 'WRITING' ? applyWritingScorePolicy(rubric.standard, task.exercise_type, raw, assessment, task.course_grading_policy === 'course-evidence-v1') : applySpeakingScorePolicy(raw, rubric.standard, task, assessment, scores.task_achievement) : undefined;
  if (policy) raw = policy.final_score;
  return { ...(input.teacher_notes !== undefined ? { teacher_notes: input.teacher_notes } : {}), reviewed_ai_feedback: reviewedAi, feedback_tags: feedbackTags, ...(assessment ? { task_assessment: assessment, score_policy: policy } : {}), raw_score: raw, max_score: rubric.max_score, overall_score: rubric.standard === 'TOEIC' ? Math.round(raw / rubric.max_score * 100) : raw,
    criteria_scores: scores, rubric_snapshot: rubric };
}
