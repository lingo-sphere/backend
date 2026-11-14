import { reviewWritingLanguage } from './writing-language-review';
import { validatedWritingResult } from '@libs/common/src/utils/writing-grading.util';
import {
  feedbackTask,
  feedbackOutput,
} from '@libs/common/src/utils/writing-feedback.test-fixtures';

describe('Selective language review after measured aspect-only false positives', () => {
  it('does not feed a style-only error observation into personalized Writing SRS', async () => {
    const f = fixture();
    const task = { ...f.task, learning_targets: [{ key: 'GRAMMAR:TENSES_PRESENT_CONTINUOUS', kind: 'GRAMMAR' as const, label: 'Thì tiếp diễn', label_en: 'Progressive aspect' }] };
    const output = { ...f.output, learning_observations: [{ key: task.learning_targets[0].key, outcome: 'ERROR' as const, evidence: ['enjoy'], explanation: 'Match aspects.' }] };
    const engine: any = { generateCompletion: async () => ({ success: true, json: { decisions: [{ index: 0, classification: 'OPTIONAL_STYLE', explanation: 'Gợi ý tùy chọn.' }] } }) };
    const result = await reviewWritingLanguage(engine, output, task);
    expect(result.output.learning_observations[0].outcome).toBe('NOT_OBSERVED');
  });
  function fixture(subject = 'I', verb = 'enjoy', corrected = 'am enjoying') {
    const task = {
      ...feedbackTask,
      grading_version: 'writing-v3' as const,
      student_submission: `${subject} am looking at the paintings and ${verb} their colours.`,
    };
    const raw: any = feedbackOutput(task);
    raw.grammar_errors = [
      {
        original: verb,
        corrected,
        category: 'GRAMMAR',
        rule_code: 'TENSES_PRESENT_CONTINUOUS',
        explanation: 'Match the earlier aspect.',
      },
    ];
    return { task, output: validatedWritingResult(raw, task) };
  }
  it('marks an optional aspect change as STYLE without inventing a new numeric grade', async () => {
    const f = fixture(),
      engine: any = {
        generateCompletion: jest.fn(async () => ({
          success: true,
          json: {
            decisions: [
              {
                index: 0,
                classification: 'OPTIONAL_STYLE',
                explanation:
                  'Hai cụm động từ có thể dùng thì khác nhau theo ý nghĩa.',
              },
            ],
          },
        })),
      };
    const result = await reviewWritingLanguage(engine, f.output, f.task);
    expect(result.output.grammar_errors[0]).toMatchObject({
      category: 'STYLE',
      rule_code: null,
    });
    expect(result.output.criteria_scores).toEqual(f.output.criteria_scores);
    expect(result.output.overall_score).toBe(f.output.overall_score);
    expect(
      (result.output as any).language_verification.reviewed_indices,
    ).toEqual([0]);
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
  });
  it('keeps a verified substantive verb-form error instead of downgrading every coordinated verb', async () => {
    const f = fixture('She', 'explain', 'explaining'),
      engine: any = {
        generateCompletion: jest.fn(async () => ({
          success: true,
          json: {
            decisions: [
              {
                index: 0,
                classification: 'CONFIRMED_ERROR',
                explanation: 'Dạng động từ cần sửa.',
              },
            ],
          },
        })),
      };
    expect(
      (await reviewWritingLanguage(engine, f.output, f.task)).output
        .grammar_errors[0].category,
    ).toBe('GRAMMAR');
  });
  it('does not add a second model call for ordinary agreement, vocabulary, or an error-free response', async () => {
    const engine: any = { generateCompletion: jest.fn() };
    const output = validatedWritingResult(feedbackOutput(), {
      ...feedbackTask,
      grading_version: 'writing-v3',
    });
    await reviewWritingLanguage(engine, output, {
      ...feedbackTask,
      grading_version: 'writing-v3',
    });
    expect(engine.generateCompletion).not.toHaveBeenCalled();
  });
  it.each([
    null,
    { decisions: [] },
    {
      decisions: [
        {
          index: 99,
          classification: 'OPTIONAL_STYLE',
          explanation: 'Wrong source.',
        },
      ],
    },
  ])(
    'fails closed if selective verification is absent or refers to another correction',
    async (json) => {
      const f = fixture(),
        engine: any = {
          generateCompletion: async () => ({ success: true, json }),
        };
      await expect(
        reviewWritingLanguage(engine, f.output, f.task),
      ).rejects.toThrow('WRITING_SELECTIVE_VERIFICATION_FAILED');
    },
  );
  it('never calls a model to reinterpret a historical v2 assessment', async () => {
    const f = fixture(),
      engine: any = { generateCompletion: jest.fn() };
    await reviewWritingLanguage(
      engine,
      { ...f.output, grading_version: 'writing-v2' },
      f.task,
    );
    expect(engine.generateCompletion).not.toHaveBeenCalled();
  });
});
