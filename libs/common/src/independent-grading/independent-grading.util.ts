import { createHash } from 'crypto';
import { sharedIndependentRubric } from './shared-rubric.util';
import { resolveCourseQuestionSkill } from '../utils/course-question-skill.util';

// An allowlist, not deletion from an AI-rich document. Never send model
// transcripts, model answers, scores, learner identities or other raters' work.
const promptFields = ['title', 'exercise_type', 'grading_standard', 'task_prompt', 'prompt_text_en', 'prompt_text', 'instruction',
  'source_text', 'reference_text', 'prompt_image_id', 'prompt_image_url', 'prompt_file_url', 'prompt_audio_id', 'prompt_audio_url', 'level'];
const strings = (value: any) => typeof value === 'string' ? value : '';
export function independentTask(task: any = {}) {
  task = task && typeof task === 'object' ? task : {};
  const result: Record<string, any> = {};
  for (const key of promptFields) if (typeof task[key] === 'string') result[key] = task[key];
  if (Array.isArray(task.task_requirements)) result.task_requirements = task.task_requirements.map((r: any) =>
    typeof r === 'string' ? r : strings(r?.text || r?.description || r?.requirement));
  for (const key of ['dialogue_turns', 'turns']) if (Array.isArray(task[key])) result[key] = task[key].map((r: any) => ({
    turn_number: r.turn_number, prompt: strings(r.prompt || r.question || r.question_text || r.prompt_text),
    audio_url: strings(r.audio_url || r.prompt_audio_url),
  }));
  if (task.dialogue_scenario && typeof task.dialogue_scenario === 'object') {
    const scenario = task.dialogue_scenario;
    result.dialogue_scenario = {
      setting: strings(scenario.setting), setting_vi: strings(scenario.setting_vi), user_role: strings(scenario.user_role),
      overall_goals_vi: Array.isArray(scenario.overall_goals_vi) ? scenario.overall_goals_vi.filter((s: any) => typeof s === 'string') : [],
      turns: Array.isArray(scenario.turns) ? scenario.turns.map((r: any) => ({
        turn_number: r.turn_number, speaker: r.speaker,
        // AI here is the authored dialogue partner, not assessment feedback.
        prompt: r.speaker === 'AI' ? strings(r.text_en) : strings(r.user_guidance?.turn_goal_vi || r.user_guidance?.goal_vi),
        audio_url: r.speaker === 'AI' ? strings(r.prompt_audio_id) : '',
      })) : [],
    };
  }
  return result;
}
export function independentSkillSource(row: any) {
  const skill = row.skill;
  const originalTask = row.task_snapshot ? { ...row.task_snapshot } : { ...row.exercise, title: row.title, exercise_type: row.exercise_type,
    task_prompt: row.exercise?.task_prompt || row.exercise?.prompt_text_en || row.exercise?.prompt_text };
  originalTask.exercise_type ||= row.exercise_type;
  let rubric: ReturnType<typeof sharedIndependentRubric> = null;
  let rubricError = '';
  try {
    if (!row.task_snapshot) throw new Error('Thiếu snapshot đề/rubric lịch sử; cần khôi phục trước khi chấm');
    rubric = sharedIndependentRubric(skill, originalTask, row.ai_evaluation);
  } catch (error) { rubricError = error.message; }
  const taskAvailable = ['task_prompt', 'prompt_text_en', 'prompt_text', 'source_text', 'reference_text', 'prompt_image_id', 'prompt_file_url'].some(k => strings(originalTask[k]).trim()) ||
    Boolean(originalTask.dialogue_scenario?.turns?.length);
  const storedText = typeof row.content === 'string' || typeof row.essay_text === 'string';
  const hasAudio = Boolean(row.audio_url || row.dialogue_turns_results?.some((r: any) => r.audio_url || r.audio_data || r.recording_media_id));
  const empty = skill === 'WRITING' ? storedText && !strings(row.content || row.essay_text).trim()
    : row.is_empty_submission === true || row.recording_duration_seconds === 0 && !hasAudio && !row.audio_deleted_at;
  return {
    skill, task: independentTask(originalTask), rubric, fixed_rubric: rubric, task_available: taskAvailable && Boolean(rubric), rubric_error: rubricError,
    task_source: row.task_snapshot ? 'SAVED_SNAPSHOT' : row.exercise ? 'CURRENT_EXERCISE_LEGACY_FALLBACK' : 'MISSING',
    empty_submission: Boolean(empty),
    content: skill === 'WRITING' ? strings(row.content || row.essay_text) : '',
    audio_url: skill === 'SPEAKING' ? strings(row.audio_url) : '',
    recordings: skill === 'SPEAKING' && Array.isArray(row.dialogue_turns_results) ? row.dialogue_turns_results.map((r: any) => ({
      turn_number: r.turn_number, audio_url: strings(r.audio_url), audio_data: strings(r.audio_data), recording_media_id: strings(r.recording_media_id),
    })) : [],
    questions: [],
  };
}
export function independentSessionSource(row: any) {
  return {
    skill: 'OBJECTIVE', task: { title: 'Bài kiểm tra khóa học', exercise_type: row.test_type }, rubric: null,
    content: '', audio_url: '', recordings: [],
    questions: (row.raw_questions || []).map((q: any, index: number) => {
      const answer = (row.interim_answers || []).find((a: any) => a.question_index === index);
      return { index, skill_type: resolveCourseQuestionSkill(q), text: strings(q.question_text || q.prompt || q.text),
        passage: strings(q.passage || q.passage_text || q.context), image_url: strings(q.image_url || q.image_id),
        audio_url: strings(q.audio_url || q.audio_id || q.media_url),
        options: Array.isArray(q.options) ? q.options.map((o: any) => typeof o === 'string' ? o : strings(o?.text || o?.content || o?.label)) : [],
        selected_option: strings(answer?.selected_option) || (Number.isInteger(answer?.selected_index) ? String.fromCharCode(65 + answer.selected_index) : ''),
      };
    }),
  };
}
export function independentSourceHash(source: unknown) {
  const { submissions, ...frozen } = source as Record<string, unknown>;
  return createHash('sha256').update(JSON.stringify(frozen)).digest('hex');
}

function extractAiCriteriaScores(row: any): Record<string, number> | null {
  if (!row || row.grading_origin === 'TEACHER') return null;
  const raw = row.ai_evaluation?.criteria_scores;
  const result: Record<string, number> = {};
  const put = (key: string, val: unknown) => {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 100) {
      result[key] = val;
    }
  };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, val] of Object.entries(raw)) put(key, val);
  }
  if (Object.keys(result).length === 0) {
    if (row.skill === 'SPEAKING') {
      put('pronunciation', row.pronunciation_score);
      put('fluency', row.fluency_score);
      put('grammatical_accuracy', row.grammar_score);
      put('lexical_resource', row.vocabulary_score);
      put('task_achievement', row.content_score);
      put('naturalness', row.coherence_score);
    } else if (row.skill === 'WRITING') {
      put('task_achievement', row.task_achievement_score);
      put('grammatical_accuracy', row.grammatical_accuracy_score);
      put('lexical_resource', row.lexical_resource_score);
      put('coherence', row.coherence_score);
      put('naturalness', row.naturalness_score);
      put('register', row.register_score);
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function extractAutoQuestionGrades(row: any): Array<{ index: number; is_correct: boolean }> | null {
  if (!Array.isArray(row?.raw_questions) || !row.raw_questions.length) return null;
  return row.raw_questions.map((q: any, index: number) => {
    const answer = (row.interim_answers || []).find((a: any) => a.question_index === index);
    const options = Array.isArray(q.options) ? q.options : [];
    const selectedOption =
      strings(answer?.selected_option) ||
      (Number.isInteger(answer?.selected_index) ? String.fromCharCode(65 + answer.selected_index) : '');
    const correctAns = strings(q.correct_answer || q.correct_option);
    let isCorrect = false;
    if (selectedOption && correctAns) {
      if (selectedOption.trim().toUpperCase() === correctAns.trim().toUpperCase()) {
        isCorrect = true;
      } else if (Number.isInteger(answer?.selected_index)) {
        const optValue = options[answer.selected_index];
        const optText = typeof optValue === 'object' && optValue ? strings(optValue.text || optValue.content) : strings(optValue);
        if (optText.trim().toLowerCase() === correctAns.trim().toLowerCase()) {
          isCorrect = true;
        }
      }
    }
    return { index, is_correct: isCorrect };
  });
}

export function independentContext(row: any, kind: string, id: string) {
  const ai = row.original_ai_score ?? row.ai_score ?? row.ai_evaluation?.overall_score ?? (row.skill === 'OBJECTIVE' ? row.score : row.grading_origin !== 'TEACHER' ? row.overall_score : null);
  const originalOutcome = row.ai_evaluation?.task_assessment?.outcome;
  const outcome = ({ ON_TOPIC: 'ON_TASK', PARTIAL_TASK: 'PARTIAL' } as Record<string, string>)[originalOutcome] || originalOutcome;
  const aiCriteriaScores = row.skill === 'OBJECTIVE' ? null : extractAiCriteriaScores(row);
  const aiQuestionGrades = row.skill === 'OBJECTIVE' ? extractAutoQuestionGrades(row) : null;
  return { kind, id, skill: row.skill, course_id: row.course_id, session_id: row.session_id, user_id: row.user_id,
    ai_score: typeof ai === 'number' && Number.isFinite(ai) ? ai : null,
    ai_outcome: ['ON_TASK', 'PARTIAL', 'OFF_TOPIC', 'UNGRADABLE'].includes(outcome) ? outcome : null,
    ai_criteria_scores: aiCriteriaScores,
    ai_question_grades: aiQuestionGrades,
    original_ai_raw_score: row.original_ai_raw_score ?? row.ai_evaluation?.raw_score ?? row.raw_score ?? null,
    original_max_score: row.max_score ?? row.ai_evaluation?.max_score ?? 100,
    grading_standard: row.grading_standard || row.task_snapshot?.grading_standard || row.ai_evaluation?.rubric_snapshot?.standard || 'PRACTICAL' };
}
