import { reviewWritingFeedback } from './writing-feedback-review';
import { feedbackTask, feedbackOutput } from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { validatedWritingResult } from '@libs/common/src/utils/writing-grading.util';

describe('Conditional Writing feedback review', () => {
  const task = { ...feedbackTask, student_submission: 'Students is sitting. Everybody look happy.' };
  const primary = () => {
    const raw = feedbackOutput(task);
    raw.grammar_errors = [{ original: 'Students is', corrected: 'Students are', category: 'GRAMMAR', explanation: 'Chủ ngữ số nhiều dùng are.' }];
    raw.improved_version = 'Students are sitting. Everybody looks happy.';
    return raw;
  };
  it('does not add a provider call when the feedback is already complete', async () => {
    const raw = primary(); raw.improved_version = 'Students are sitting. Everybody look happy.';
    const engine = { generateCompletion: jest.fn() };
    await reviewWritingFeedback(engine as any, validatedWritingResult(raw, task), task);
    expect(engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('repairs missed errors once and preserves visual/task scores even if the reviewer changes them', async () => {
    const raw = primary();
    const patch = { ...raw, grammar_errors: [...raw.grammar_errors,
      { original: 'Everybody look', corrected: 'Everybody looks', category: 'GRAMMAR', explanation: 'Everybody là chủ ngữ số ít, dùng looks.' }],
      criteria_scores: { ...raw.criteria_scores, task_achievement: 100, grammatical_accuracy: 40 },
      sentence_reviews: {
        S1: { corrected: 'Students are sitting.', category: 'GRAMMAR', rule_code: 'SUBJECT_VERB_AGREEMENT', explanation: 'Chủ ngữ số nhiều cần are.' },
        S2: { corrected: 'Everybody looks happy.', category: 'GRAMMAR', rule_code: 'SUBJECT_VERB_AGREEMENT', explanation: 'Everybody là chủ ngữ số ít nên dùng looks.' },
      },
    };
    const completion = { success: true, json: patch };
    const engine = { generateCompletion: jest.fn(async () => completion) };
    const result = await reviewWritingFeedback(engine as any, validatedWritingResult(raw, task), task);
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
    expect(result.output.grammar_errors).toHaveLength(2);
    expect(result.output.criteria_scores.task_achievement).toBe(raw.criteria_scores.task_achievement);
    expect(result.output.criteria_scores.grammatical_accuracy).toBe(40);
  });
  it('does not publish an unresolved reference as fully corrected', async () => {
    const raw = primary();
    const engine = { generateCompletion: jest.fn(async () => ({ success: true, json: raw })) };
    await expect(reviewWritingFeedback(engine as any, validatedWritingResult(raw, task), task)).rejects.toThrow('WRITING_FEEDBACK_COVERAGE_FAILED');
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
  });
});
