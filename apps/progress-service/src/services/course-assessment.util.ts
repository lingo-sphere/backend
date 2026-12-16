import { currentSpeakingTask, SPEAKING_TASK_POLICY } from '@libs/common/src/utils/speaking-calibration.util';
import { BadRequestException } from '@nestjs/common';
import { resolveCourseQuestionSkill } from '@libs/common/src/utils/course-question-skill.util';
import { speakingProfile } from '@libs/common/src/utils/speaking-grading.util';
import {
  validateWritingTask,
  WritingTask,
} from '@libs/common/src/utils/writing-grading.util';

const HTML_ENTITY_MAP: Record<string, string> = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&#x27;': "'",
};

export function stripHtmlToPlainText(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  if (!/<\/?[a-z][\s\S]*?>/i.test(value)) return value.trim();
  return value
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(
      /&(?:nbsp|amp|lt|gt|quot|#39|#x27);/gi,
      (entity) => HTML_ENTITY_MAP[entity.toLowerCase()] ?? entity,
    )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type CourseSkill = 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING';
export interface CourseAssessmentSnapshot {
  version: string;
  required: CourseSkill[];
  questions: Array<Record<string, any>>;
  quiz_audio?: string;
  speaking: Record<string, any>;
  writing: Record<string, any>;
  /** Mỗi câu Speaking/Writing trong đề là một task riêng, chấm và lưu bài nộp riêng. */
  speaking_tasks?: Array<Record<string, any>>;
  writing_tasks?: Array<Record<string, any>>;
  passing_score: number;
  minimum_scores: Partial<Record<CourseSkill, number>>;
  weights: Partial<Record<CourseSkill, number>>;
  duration_minutes: number;
  order_index: number;
  comparison_group?: string;
  measurement_profile_id?: string;
  measurement_profile?: any;
  measurement_warning?: string;
}

/** Authoritative task data is resolved once and frozen for the whole attempt. */
export function courseAssessmentSnapshot(
  curriculum: Record<string, any>,
  moduleId: string,
  testType: string,
): CourseAssessmentSnapshot {
  const course = curriculum.course || curriculum;
  const final = testType === 'final-test';
  const module = (curriculum.curriculum || curriculum.modules || []).find(
    (m: any) => String(m._id) === moduleId,
  );
  if (!final && !module)
    throw new BadRequestException('Không tìm thấy chương học');
  const source = final ? course : module;
  const config = source.assessment_config || {};
  const prefix = final ? 'final_test_' : '';
  const speaking = currentSpeakingTask({
    exercise_type: 'OPINION_RESPONSE',
    grading_standard: 'PRACTICAL',
    cefr_level: 'B1',
    ...config.speaking,
    course_grading_policy: 'course-evidence-v1',
    task_policy_version: SPEAKING_TASK_POLICY,
    prompt_file_url: source[`${prefix}speaking_file_url`] || source[`${prefix}speaking_prompt_file_url`] || config.speaking?.prompt_file_url,
    task_prompt: source[`${prefix}speaking_prompt`] || '',
  });
  const writing = {
    exercise_type: 'EXPRESS_OPINION',
    grading_standard: 'PRACTICAL',
    writing_level: 'B1',
    ...config.writing,
    course_grading_policy: 'course-evidence-v1',
    grading_version: 'writing-v4',
    prompt_file_url: source[`${prefix}writing_file_url`] || source[`${prefix}writing_prompt_file_url`] || config.writing?.prompt_file_url,
    task_prompt: source[`${prefix}writing_prompt`] || '',
  };
  const plainSpeakingPrompt = stripHtmlToPlainText(speaking.task_prompt);
  const plainWritingPrompt = stripHtmlToPlainText(writing.task_prompt);
  const four =
    course.category === 'TOEIC_4_SKILLS' ||
    (course.skills || []).includes('SPEAKING') ||
    (course.skills || []).includes('WRITING') ||
    !!plainSpeakingPrompt ||
    !!plainWritingPrompt;
  const required: CourseSkill[] = four
    ? ['LISTENING', 'READING', 'SPEAKING', 'WRITING']
    : ['LISTENING', 'READING'];
  const allQuestions = (
    source[
      final
        ? 'final_test_questions'
        : testType === 'challenge'
        ? 'challenge_questions'
        : 'post_mini_questions'
    ] || []
  ).map((q: any, index: number) => {
    const skill = resolveCourseQuestionSkill(q);
    if (!skill) throw new BadRequestException(`Câu ${index + 1} chưa được phân loại kỹ năng. Vui lòng liên hệ giáo viên.`);
    return { ...q, skill_type: skill };
  });
  // Câu trắc nghiệm chỉ gồm Listening/Reading; câu Speaking/Writing trở thành task chấm riêng.
  const questions = allQuestions.filter((q: any) => q.skill_type === 'LISTENING' || q.skill_type === 'READING');
  const speaking_tasks = buildSkillTasks('SPEAKING', allQuestions, speaking, plainSpeakingPrompt);
  const writing_tasks = buildSkillTasks('WRITING', allQuestions, writing, plainWritingPrompt);
  if (four) {
    if (!speaking_tasks.length || !writing_tasks.length)
      throw new BadRequestException(
        'Bài kiểm tra 4 kỹ năng thiếu đề Nói hoặc Viết. Vui lòng liên hệ giáo viên.',
      );
    for (const task of speaking_tasks) speakingProfile(task.exercise_type, task.grading_standard);
    for (const task of writing_tasks)
      validateWritingTask({
        ...task,
        student_submission: 'Validate task configuration.',
      } as WritingTask);
    for (const skill of ['LISTENING', 'READING'])
      if (!questions.some((q: any) => q.skill_type === skill))
        throw new BadRequestException(
          `Bài kiểm tra thiếu câu hỏi được phân loại ${skill}. Vui lòng liên hệ giáo viên.`,
        );
  }
  if (!questions.length)
    throw new BadRequestException(
      'Bài kiểm tra chưa có câu hỏi. Vui lòng liên hệ giáo viên.',
    );
  const passing = final
    ? source.final_test_passing_score ?? 70
    : testType === 'challenge'
    ? source.challenge_passing_score ?? 80
    : source.post_mini_passing_score ?? 60;
  const weights = Object.fromEntries(
    required.map((skill) => [skill, config.weights?.[skill] ?? 1]),
  );
  const minimum_scores = config.minimum_scores || {};
  if (
    !Number.isFinite(passing) ||
    passing < 0 ||
    passing > 100 ||
    Object.values(weights).some((n: any) => !Number.isFinite(n) || n <= 0) ||
    Object.values(minimum_scores).some(
      (n: any) => !Number.isFinite(n) || n < 0 || n > 100,
    )
  )
    throw new BadRequestException('Cấu hình điểm đạt không hợp lệ');
  const duration =
    config.duration_minutes ??
    (final
      ? (source.final_test_duration_minutes ?? 60)
      : (source.challenge_duration_minutes ?? 15));
  if (!Number.isFinite(duration) || duration < 1 || duration > 240)
    throw new BadRequestException('Thời gian kiểm tra không hợp lệ');
  return {
    comparison_group: typeof config.comparison_group === 'string' ? config.comparison_group.trim() : '',
    measurement_profile_id: typeof config.measurement_profile_id === 'string' ? config.measurement_profile_id : undefined,
    version: 'course-assessment-v2',
    required,
    questions,
    quiz_audio: final ? source.final_test_audio_url : (source.test_audio_url || source.challenge_audio_url || source.audio_url),
    speaking: speaking_tasks[0] || speaking,
    writing: writing_tasks[0] || writing,
    speaking_tasks,
    writing_tasks,
    weights,
    minimum_scores,
    passing_score: passing,
    duration_minutes: duration,
    order_index: final ? 0 : Number(source.order_index || 1),
  };
}

const TASK_OVERRIDE_FIELDS = [
  'exercise_type', 'grading_standard', 'instruction', 'source_text', 'reference_text', 'reference_answer',
  'image_description', 'task_requirements', 'keywords', 'min_words', 'max_words',
  'prep_time_seconds', 'response_time_seconds', 'cefr_level', 'writing_level',
];

/**
 * Task Speaking/Writing của đề: mỗi câu S/W trong danh sách câu hỏi là một task.
 * Đề cũ chưa có câu S/W thì dùng đề bài chung (speaking_prompt / writing_prompt) làm task duy nhất.
 */
export function buildSkillTasks(
  skill: 'SPEAKING' | 'WRITING',
  allQuestions: Array<Record<string, any>>,
  base: Record<string, any>,
  legacyPrompt: string,
): Array<Record<string, any>> {
  const items = allQuestions.filter((q) => q.skill_type === skill);
  if (!items.length) {
    return legacyPrompt ? [{ ...base, task_prompt: legacyPrompt, task_index: 0, task_key: `${skill.toLowerCase()}-1` }] : [];
  }
  return items.map((q, index) => {
    const overrides = Object.fromEntries(
      TASK_OVERRIDE_FIELDS.filter((key) => q[key] !== undefined && q[key] !== null && q[key] !== '').map((key) => [key, q[key]]),
    );
    const rawQuestionText = typeof q.question_text === 'string' ? q.question_text.trim() : '';
    const plainQuestionText = stripHtmlToPlainText(rawQuestionText);
    return {
      ...base,
      ...overrides,
      task_prompt:
        skill === 'WRITING'
          ? (plainQuestionText ? rawQuestionText : '')
          : plainQuestionText,
      prompt_file_url: q.image_url || q.prompt_file_url || undefined,
      prompt_audio_url: q.audio_url || undefined,
      task_index: index,
      task_key: String(q.id || q._id || `${skill.toLowerCase()}-${index + 1}`),
    };
  });
}

/** Danh sách task của một kỹ năng trong snapshot (tương thích phiên cũ chỉ có 1 task). */
export function snapshotSkillTasks(snapshot: Record<string, any> | undefined, skill: 'SPEAKING' | 'WRITING') {
  const key = skill === 'SPEAKING' ? 'speaking' : 'writing';
  const tasks = snapshot?.[`${key}_tasks`];
  if (Array.isArray(tasks) && tasks.length) return tasks as Array<Record<string, any>>;
  const single = snapshot?.[key];
  return single?.task_prompt ? [{ ...single, task_index: 0 }] : [];
}

/**
 * Điểm Speaking/Writing của phiên = trung bình điểm các task.
 * - `submissions`: các bài nộp đã chấm xong (AI_GRADED / TEACHER_REVIEWED).
 * - Khi truyền `options.allSubmissions` (phiên đã khóa nộp, không còn IN_PROGRESS):
 *   + Task có bài nộp nhưng chưa chấm xong -> tiếp tục chờ (chưa chốt điểm kỹ năng).
 *   + Task không có bài nộp nào (học viên bỏ qua / thoát sớm / hết giờ) -> tính 0 điểm thay vì kẹt AWAITING_GRADING vĩnh viễn.
 */
export function skillTaskScores(
  snapshot: Record<string, any> | undefined,
  submissions: Array<{ skill?: string; task_index?: number | null; final_score?: number | null; status?: string }>,
  options?: {
    allSubmissions?: Array<{ skill?: string; task_index?: number | null; status?: string }>;
  },
): Partial<Record<'SPEAKING' | 'WRITING', number>> {
  const result: Partial<Record<'SPEAKING' | 'WRITING', number>> = {};
  const required = Array.isArray(snapshot?.required) ? (snapshot.required as string[]) : [];
  const treatUnsubmittedAsZero = Array.isArray(options?.allSubmissions);
  for (const skill of ['SPEAKING', 'WRITING'] as const) {
    if (required.length && !required.includes(skill)) continue;
    const tasks = snapshotSkillTasks(snapshot, skill);
    if (!tasks.length && !required.includes(skill)) continue;
    const graded = submissions.filter(
      (row) => row.skill === skill && typeof row.final_score === 'number' && Number.isFinite(row.final_score),
    );
    if (!graded.length && !treatUnsubmittedAsZero) continue;
    const allForSkill = (options?.allSubmissions || []).filter((row) => row.skill === skill);
    const taskCount = Math.max(1, tasks.length);
    const scores: number[] = [];
    let waitingOnPendingSubmission = false;
    for (let index = 0; index < taskCount; index += 1) {
      const row = graded.find((item) => (item.task_index ?? 0) === index);
      if (row) {
        scores.push(row.final_score as number);
        continue;
      }
      if (treatUnsubmittedAsZero) {
        const hasPendingSubmission = allForSkill.some((item) => (item.task_index ?? 0) === index);
        if (hasPendingSubmission) {
          waitingOnPendingSubmission = true;
          break;
        }
        scores.push(0);
      }
    }
    if (!waitingOnPendingSubmission && scores.length === taskCount) {
      result[skill] = Math.round(scores.reduce((sum, n) => sum + n, 0) / taskCount);
    }
  }
  return result;
}

/** Câu trắc nghiệm (Listening/Reading) của danh sách câu hỏi thô. */
export function objectiveCourseQuestions<T extends Record<string, any>>(questions: T[]): T[] {
  return questions.filter((q) => {
    const skill = resolveCourseQuestionSkill(q);
    return skill !== 'SPEAKING' && skill !== 'WRITING';
  });
}

/** Only learner-visible task context; reference answers and marking rubrics stay server-side. */
export function publicCourseSkillProfile(task: Record<string, any> = {}) {
  return Object.fromEntries(['task_prompt', 'exercise_type', 'grading_standard', 'instruction', 'source_text',
    'reference_text', 'task_requirements', 'keywords', 'min_words', 'max_words', 'prompt_file_url',
    'prompt_audio_url', 'prep_time_seconds', 'response_time_seconds', 'task_index', 'task_key',
  ].filter(key => task[key] !== undefined).map(key => [key, task[key]]));
}

export function meetsCourseMinimumScores(
  snapshot: Pick<CourseAssessmentSnapshot, 'required' | 'minimum_scores'> | undefined,
  scores: Partial<Record<CourseSkill, number>> | undefined,
): boolean {
  const required = Array.isArray(snapshot?.required) ? snapshot.required : [];
  const minimumScores = snapshot?.minimum_scores || {};
  return required.every((skill) => {
    const minRequired = minimumScores[skill] ?? 0;
    if (minRequired <= 0) return true;
    const actual = scores?.[skill];
    return typeof actual === 'number' && Number.isFinite(actual) && actual >= minRequired;
  });
}

export function aggregateCourseScores(
  snapshot: CourseAssessmentSnapshot,
  scores: Partial<Record<CourseSkill, number>>,
) {
  const missing = snapshot.required.filter(
    (skill) =>
      typeof scores[skill] !== 'number' ||
      !Number.isFinite(scores[skill]) ||
      scores[skill] < 0 ||
      scores[skill] > 100,
  );
  if (missing.length)
    return { score: null, is_passed: null, missing_skills: missing };
  const sum = snapshot.required.reduce(
    (n, skill) => n + snapshot.weights[skill],
    0,
  );
  const score = Math.round(
    snapshot.required.reduce(
      (n, skill) => n + scores[skill] * snapshot.weights[skill],
      0,
    ) / sum,
  );
  return {
    score,
    is_passed:
      score >= snapshot.passing_score &&
      meetsCourseMinimumScores(snapshot, scores),
    missing_skills: [],
  };
}
export function courseSessionElapsedSeconds(session: {
  started_at?: Date;
  submitted_at?: Date;
  expires_at?: Date;
} | null): number | undefined {
  if (!session?.started_at || !session.submitted_at) return undefined;
  const end = Math.min(session.submitted_at.getTime(), session.expires_at?.getTime() ?? Infinity);
  if (!Number.isFinite(end) || !Number.isFinite(session.started_at.getTime())) return undefined;
  return Math.max(0, Math.floor((end - session.started_at.getTime()) / 1000));
}

export function courseQuestionAudioUrl(question: Record<string, unknown>, sharedAudio?: string): string | undefined {
  if (typeof question.audio_url === 'string' && question.audio_url.trim()) return question.audio_url;
  if (typeof question.media_url === 'string' && /(?:\.(?:mp3|wav|ogg|webm|m4a|aac)(?:[?#].*)?$|^data:audio\/|^blob:)/i.test(question.media_url)) {
    return question.media_url;
  }
  return resolveCourseQuestionSkill(question) === 'LISTENING' ? sharedAudio : undefined;
}
