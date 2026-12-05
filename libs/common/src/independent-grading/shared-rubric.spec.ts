import { gradeByTeacher, teacherRubric } from '../utils/teacher-grading.util';
import { rubricWeightedScore } from '../utils/assessment-rubric.util';
import { speakingWeightedScore, applySpeakingScorePolicy } from '../utils/speaking-score-policy.util';
import { applyWritingScorePolicy } from '../utils/writing-score-policy.util';
import { currentSpeakingTask } from '../utils/speaking-calibration.util';
import { controlledSpeakingResult } from '../utils/controlled-speaking-result.util';
import { validatedSpeakingResult } from '../utils/speaking-grading.util';
import { validatedWritingResult, WRITING_CRITERIA, writingProfile } from '../utils/writing-grading.util';
import { independentSkillSource, independentSourceHash } from './independent-grading.util';
import { sharedIndependentRubric, gradeSharedIndependentRubric } from './shared-rubric.util';
import { IndependentGradingService } from './independent-grading.service';
import { fixedRubric } from './fixed-rubric.util';

const picture = currentSpeakingTask({ exercise_type: 'DESCRIBE_PICTURE', grading_standard: 'PRACTICAL', task_prompt: 'Describe the band.',
  rubric: { pronunciation: 25, fluency: 25, grammar: 15, vocabulary: 25, coherence: 10 } });
const writing = { exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL', grading_version: 'writing-v4', task_prompt: 'Explain your preference.',
  rubric: { task_achievement: 25, grammar: 25, vocabulary: 25, coherence_cohesion: 25 }, student_submission: 'I prefer this option because it saves time.' };
const inputFor = (rubric: ReturnType<typeof teacherRubric>, outcome = 'ON_TASK') => ({
  criteria_scores: Object.fromEntries(rubric.criteria.map(c => [c.key, !c.applicable ? null : c.key === 'task_achievement' ? outcome === 'PARTIAL' ? 60 : outcome === 'ON_TASK' ? 90 : 0 : 85])),
  task_assessment: { outcome, reason: 'Đã nghe/đọc bài gốc và đối chiếu yêu cầu.', requirements: rubric.task_policy.requirements.map(r => ({
    requirement_id: r.id, status: outcome === 'ON_TASK' ? 'MET' : outcome === 'PARTIAL' ? 'PARTIAL' : 'MISSING', evidence: ['OFF_TOPIC', 'UNGRADABLE'].includes(outcome) ? [] : [writing.student_submission],
  })) },
});

describe('AI and independent review share the frozen task rubric', () => {
  it('uses authored Speaking weights and naturalness instead of the former fixed coherence criterion', () => {
    const rubric = sharedIndependentRubric('SPEAKING', picture);
    expect(rubric.scoring_weights).toEqual({ pronunciation: 25, fluency: 25, grammatical_accuracy: 15, lexical_resource: 25, task_achievement: 0, naturalness: 10 });
    expect(rubric.criteria.some(c => c.key === 'coherence')).toBe(false);
    const input = inputFor(rubric);
    expect(gradeSharedIndependentRubric('SPEAKING', picture, input, rubric).raw_score).toBe(speakingWeightedScore(input.criteria_scores, picture));
  });

  it.each(['ON_TASK', 'PARTIAL', 'OFF_TOPIC'])('uses identical Speaking aggregation and %s cap', outcome => {
    const rubric = teacherRubric('SPEAKING', picture), input: any = inputFor(rubric, outcome);
    const actual = gradeSharedIndependentRubric('SPEAKING', picture, input, rubric);
    expect(actual.score_policy).toEqual(applySpeakingScorePolicy(speakingWeightedScore(input.criteria_scores, picture), 'PRACTICAL', picture, input.task_assessment, input.criteria_scores.task_achievement));
  });

  it('uses the same dialogue content floor and per-turn coverage policy', () => {
    const task = { ...picture, exercise_type: 'SHORT_DIALOGUE', dialogue_scenario: { turns: [1, 2].map(turn_number => ({ turn_number, speaker: 'USER', user_guidance: { turn_goal_vi: 'Order a drink' } })) } };
    const rubric = teacherRubric('SPEAKING', task), input: any = inputFor(rubric, 'PARTIAL');
    input.task_assessment.requirements[1].status = 'MET';
    input.task_assessment.requirements[2] = { requirement_id: 'R2', status: 'MISSING', evidence: [] };
    const result = gradeSharedIndependentRubric('SPEAKING', task, input, rubric);
    expect(rubric.scoring_weights.task_achievement).toBe(30);
    expect(result.score_policy.applied_cap).toBe(50);
    expect(result.score_policy).toEqual(applySpeakingScorePolicy(speakingWeightedScore(input.criteria_scores, task), 'PRACTICAL', task, input.task_assessment, 60));
  });

  it('persists the actual AI reading rubric, then reuses it without a second coverage score', () => {
    const task = currentSpeakingTask({ exercise_type: 'READ_ALOUD', grading_standard: 'PRACTICAL', task_prompt: 'Read this text.', reference_text: 'I prefer this option because it saves time.', rubric: { pronunciation: 40, fluency: 30, grammar: 5, vocabulary: 10, coherence: 15 } });
    const acoustic: any = { provider: 'AZURE_SPEECH', version: 'azure-speaking-v1', mode: 'SCRIPTED', locale: 'en-US', result_ids: ['fixture'],
      transcript: 'I prefer this option', speech_status: 'SPEECH', duration_seconds: 3, accuracy: 88, fluency: 91, prosody: null, completeness: 40,
      confidence: .9, omitted_words: ['because'], inserted_words: [], words: [{ word: 'prefer', accuracy: 88, error_type: 'None', phonemes: [], offset_seconds: 0, duration_seconds: .5 }] };
    const output = validatedSpeakingResult(controlledSpeakingResult(task, acoustic), 'READ_ALOUD', 'PRACTICAL', task);
    const rubric = sharedIndependentRubric('SPEAKING', task, output), input: any = inputFor(rubric, 'PARTIAL');
    input.criteria_scores = output.criteria_scores;
    const reviewed = gradeSharedIndependentRubric('SPEAKING', task, input, rubric);
    expect(rubric).toEqual(output.rubric_snapshot);
    expect(reviewed.score_policy).toEqual(output.score_policy);
    expect(reviewed.overall_score).toBe(40);
    expect(rubric.criteria.find(c => c.key === 'naturalness').applicable).toBe(false);
  });

  it('persists the actual AI Writing rubric and yields the same human score with identical evidence', () => {
    const rubric = teacherRubric('WRITING', writing), input: any = inputFor(rubric);
    const model = { criteria_scores: input.criteria_scores, criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map(key => [key, { comment: 'Nhận xét có căn cứ.', evidence: [writing.student_submission] }])),
      task_assessment: input.task_assessment, score_reason: 'Hoàn thành yêu cầu.', strengths: [], weaknesses: [], actionable_tips: [], grammar_errors: [], improved_version: writing.student_submission };
    const output = validatedWritingResult(model, writing as any);
    const frozen = sharedIndependentRubric('WRITING', writing, output);
    expect(frozen).toEqual(output.rubric_snapshot);
    expect(gradeSharedIndependentRubric('WRITING', writing, input, frozen).score_policy).toEqual(output.score_policy);
  });

  it.each([false, true])('preserves frozen Writing course cap=%s even if the current task metadata changes', course => {
    const task = { ...writing, ...(course ? { course_grading_policy: 'course-evidence-v1' } : {}) };
    const rubric = teacherRubric('WRITING', task), input: any = inputFor(rubric, 'PARTIAL');
    const changed = { ...task, course_grading_policy: course ? undefined : 'course-evidence-v1' };
    const reviewed = gradeSharedIndependentRubric('WRITING', changed, input, rubric);
    expect(reviewed.score_policy).toEqual(applyWritingScorePolicy('PRACTICAL', task.exercise_type, rubricWeightedScore(rubric, input.criteria_scores), input.task_assessment, course));
    expect(reviewed.score_policy.applied_cap).toBe(course ? 79 : null);
  });

  it('keeps the original rubric when task weights are subsequently edited', () => {
    const snapshot = teacherRubric('SPEAKING', picture);
    const changed = { ...picture, rubric: { pronunciation: 100 } };
    expect(sharedIndependentRubric('SPEAKING', changed, { rubric_snapshot: snapshot })).toEqual(snapshot);
    const input: any = inputFor(snapshot);
    input.criteria_scores.pronunciation = 50;
    expect(gradeSharedIndependentRubric('SPEAKING', changed, input, snapshot).raw_score).toBe(speakingWeightedScore(input.criteria_scores, picture));
  });

  it('keeps TOEIC holistic bands rather than converting the review to Practical', () => {
    const task = { ...writing, grading_standard: 'TOEIC' }, rubric = teacherRubric('WRITING', task), input: any = { ...inputFor(rubric), raw_score: 4 };
    expect(rubric.aggregation).toBe('HOLISTIC');
    expect(rubric.max_score).toBe(writingProfile(task as any).max_score);
    expect(gradeSharedIndependentRubric('WRITING', task, input, rubric)).toMatchObject({ raw_score: 4, overall_score: 80, max_score: 5 });
  });

  it('restores the saved historical Writing profile rather than later task weights', () => {
    const profile = writingProfile(writing as any);
    const changed = { ...writing, rubric: { task_achievement: 100 } };
    const rubric = sharedIndependentRubric('WRITING', changed, { rubric_snapshot: profile, score_policy: { partial_caps_enabled: true } });
    expect(rubric.scoring_weights).toEqual(profile.weights);
    expect(rubric.task_policy.partial_caps_enabled).toBe(true);
    expect(rubric.policy_context.course_grading_policy).toBe('course-evidence-v1');
  });

  it('never exposes scores, transcript or injected model feedback through the shared rubric', () => {
    const snapshot = teacherRubric('SPEAKING', picture);
    const source = independentSkillSource({ skill: 'SPEAKING', task_snapshot: picture, audio_url: '/recording.webm', ai_evaluation: {
      rubric_snapshot: { ...snapshot, transcript: 'SECRET', overall_score: 99, criteria_feedback: { pronunciation: 'SECRET' } }, transcript: 'SECRET', overall_score: 99,
    } });
    expect(source.rubric).toEqual(snapshot);
    expect(JSON.stringify(source)).not.toContain('SECRET');
    expect(source).not.toHaveProperty('overall_score');
  });

  it('blocks uncertain legacy weights and live-exercise fallback instead of silently assigning defaults', () => {
    const source = independentSkillSource({ skill: 'SPEAKING', task_snapshot: { ...picture, exercise_type: 'READ_ALOUD' }, ai_evaluation: { criteria_scores: { naturalness: 30 } } });
    expect(source.task_available).toBe(false);
    expect(source.rubric_error).toContain('lịch sử');
    const fallback = independentSkillSource({ skill: 'WRITING', exercise: writing, exercise_type: writing.exercise_type });
    expect(fallback.task_available).toBe(false);
  });

  it('rejects a task whose requirements no longer match its saved AI rubric', () => {
    const saved = teacherRubric('SPEAKING', picture);
    expect(() => sharedIndependentRubric('SPEAKING', { ...picture, task_prompt: 'Different task.' }, { rubric_snapshot: saved })).toThrow('khớp rubric');
  });

  it('rejects AI feedback in a blind form and technical audio being graded zero', () => {
    const rubric = teacherRubric('SPEAKING', picture), input: any = inputFor(rubric);
    expect(() => gradeSharedIndependentRubric('SPEAKING', picture, { ...input, reviewed_ai_feedback: { pronunciation: 'Copied' } }, rubric)).toThrow('nhận xét AI');
    const empty: any = { ...inputFor(rubric, 'UNGRADABLE'), ungradable_reason: 'TECHNICAL_AUDIO' };
    expect(() => gradeSharedIndependentRubric('SPEAKING', picture, empty, rubric)).toThrow('khôi phục');
    expect(() => gradeByTeacher('SPEAKING', picture, empty)).toThrow('khôi phục');
  });

  it('rejects quotations outside the original Writing response', () => {
    const rubric = teacherRubric('WRITING', writing), input: any = inputFor(rubric);
    input.task_assessment.requirements[0].evidence = ['Invented response'];
    expect(() => gradeSharedIndependentRubric('WRITING', writing, input, rubric)).toThrow();
  });

  it('keeps finalized historical rubrics intact when opening a completed case', async () => {
    const legacy = fixedRubric('SPEAKING', picture);
    const job: any = { source_key: 'case', grading_status: 'FINALIZED', rubric: legacy, source_hash: 'old', votes: [], leases: [] };
    const cases: any = { findOne: jest.fn(() => ({ lean: async () => job })) };
    const records: any = { findOne: jest.fn(() => ({ lean: async () => null })) };
    const service = new IndependentGradingService(records, cases);
    const view = await service.open('case', 'reviewer', { skill: 'SPEAKING', rubric: teacherRubric('SPEAKING', picture) });
    expect(view.rubric).toBe(legacy);
    expect(view.source_hash).toBe('old');
    expect(view.can_submit).toBe(false);
  });

  it('archives an unfinished fixed rubric only when its original evidence is unchanged', async () => {
    const source = independentSkillSource({ skill: 'SPEAKING', task_snapshot: picture, audio_url: '/audio' });
    const { rubric_error, ...oldSource } = source;
    const oldRubric = fixedRubric('SPEAKING', picture);
    const oldEvidence = { ...oldSource, rubric: oldRubric, fixed_rubric: oldRubric };
    let job: any = { _id: 'case', revision: 1, source_hash: independentSourceHash(oldEvidence), rubric: oldRubric, grading_status: 'IN_PROGRESS', workflow_version: 'single-teacher-v1', votes: [], leases: [] };
    const cases: any = { findOneAndUpdate: jest.fn((_query, update) => ({ lean: async () => {
      if (update.$set) job = { ...job, ...update.$set };
      return job;
    } })) };
    const service = new IndependentGradingService({} as any, cases);
    const upgraded = await (service as any).ensure('case', source);
    expect(upgraded.rubric.version).toContain('assessment-rubric-v1:');
    expect(upgraded.source_hash).toBe(independentSourceHash(source));
    expect(cases.findOneAndUpdate.mock.calls[1][1].$push.legacy_history.rubric).toBe(oldRubric);
    expect(upgraded.leases).toEqual([]);
  });

  it('does not migrate a legacy case if the original response changed too', async () => {
    const source = independentSkillSource({ skill: 'WRITING', task_snapshot: writing, content: writing.student_submission });
    const oldRubric = fixedRubric('WRITING', writing);
    const { rubric_error, ...oldSource } = source;
    const job: any = { revision: 1, source_hash: independentSourceHash({ ...oldSource, content: 'Different original response', rubric: oldRubric, fixed_rubric: oldRubric }),
      rubric: oldRubric, grading_status: 'IN_PROGRESS', workflow_version: 'single-teacher-v1' };
    const cases: any = { findOneAndUpdate: jest.fn(() => ({ lean: async () => job })) };
    const service = new IndependentGradingService({} as any, cases);
    await expect((service as any).ensure('case', source)).rejects.toThrow('đã thay đổi');
    expect(cases.findOneAndUpdate).toHaveBeenCalledTimes(1);
  });
});
