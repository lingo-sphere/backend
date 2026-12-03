import { localizeWritingFeedback, unaccentedVietnamese, writingFeedbackNeedsRepair, reconcileWritingFeedback } from './writing-feedback-localization';
import { feedbackTask, feedbackOutput } from '@libs/common/src/utils/writing-feedback.test-fixtures';
import { validatedWritingResult } from '@libs/common/src/utils/writing-grading.util';

describe('Writing Vietnamese feedback repair', () => {
  const raw = () => {
    const value = feedbackOutput();
    value.grammar_errors[0].explanation = 'Chu ngu so nhieu nen dong tu phai la are.';
    return validatedWritingResult(value, feedbackTask);
  };
  it('detects unaccented Vietnamese without flagging correct accents or English quotes', () => {
    expect(unaccentedVietnamese("Chu ngu 'The picture' o so it nen dong tu phai them s.")).toBe(true);
    expect(unaccentedVietnamese("Chủ ngữ 'The picture' ở số ít nên động từ phải thêm s.")).toBe(false);
    expect(unaccentedVietnamese('Subject–verb agreement needs work.')).toBe(false);
    expect(unaccentedVietnamese('Đối chiếu ảnh: Hinh anh khong the xac thuc am thanh.')).toBe(true);
  });
  it('repairs only prose while preserving the grade and exact English corrections', async () => {
    const output = raw();
    const engine = { generateCompletion: jest.fn(async (request: string) => {
      const payload = JSON.parse(request);
      return { success: true, json: { texts: Object.fromEntries(Object.keys(payload.texts).map(key => [key, 'Chủ ngữ số nhiều cần động từ phù hợp.'])), learning_observations: [] } };
    }) };
    const result = await localizeWritingFeedback(engine as any, output, feedbackTask);
    expect(result.output.overall_score).toBe(output.overall_score);
    expect(result.output.grammar_errors[0].original).toBe(output.grammar_errors[0].original);
    expect(result.output.grammar_errors[0].corrected).toBe(output.grammar_errors[0].corrected);
    expect(result.output.grammar_errors[0].explanation).toContain('Chủ ngữ');
    expect(writingFeedbackNeedsRepair(result.output)).toBe(false);
    expect(engine.generateCompletion).toHaveBeenCalledTimes(1);
  });
  it('does not add a provider call for already acceptable prose', async () => {
    const value = feedbackOutput();
    value.grammar_errors[0].explanation = 'Chủ ngữ số nhiều cần động từ are.';
    const engine = { generateCompletion: jest.fn() };
    await localizeWritingFeedback(engine as any, validatedWritingResult(value, feedbackTask), feedbackTask);
    expect(engine.generateCompletion).not.toHaveBeenCalled();
  });
  it('rejects a repair that still returns unaccented Vietnamese', async () => {
    const engine = { generateCompletion: jest.fn(async (request: string) => ({ success: true,
      json: { texts: JSON.parse(request).texts, learning_observations: [] } })) };
    await expect(localizeWritingFeedback(engine as any, raw(), feedbackTask)).rejects.toThrow('WRITING_FEEDBACK_LOCALIZATION_FAILED');
  });
  it('requests review for positive learning credit with an explicitly negative explanation', () => {
    const value = feedbackOutput();
    (value as any).learning_observations = [{ outcome: 'APPLIED', explanation: 'Người học có cố gắng nhưng bị nhầm lẫn cấu trúc.' }];
    expect(writingFeedbackNeedsRepair(value)).toBe(true);
  });
  it('repairs reversed summary terminology from the detailed correction without changing English', () => {
    const value = { grammar_errors: [{ original: 'very good', corrected: 'very well', explanation: "Dùng trạng từ 'well' thay cho tính từ 'good'." }],
      weaknesses: ["Dùng trạng từ 'good' thay vì tính từ 'well'.", 'Sai dạng V_nguyên_mau.'],
      criteria_feedback: { lexical_resource: { comment: 'Dùng từ trạng thay cho tính từ.', evidence: ['plays very good'] } },
      learning_observations: [{ outcome: 'APPLIED', evidence: ['is sit'], explanation: 'Người học sử dụng sai dạng động từ.' }] };
    reconcileWritingFeedback(value);
    expect(value.weaknesses[0]).toBe("Dùng tính từ 'good' thay vì trạng từ 'well'.");
    expect(value.weaknesses[1]).toContain('V nguyên mẫu');
    expect(value.criteria_feedback.lexical_resource.comment).toBe(value.grammar_errors[0].explanation);
    expect(value.grammar_errors[0].corrected).toBe('very well');
    expect(value.learning_observations[0].outcome).toBe('NOT_OBSERVED');
    expect(value.learning_observations[0].evidence).toEqual([]);
  });
});
