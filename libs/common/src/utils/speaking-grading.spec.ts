import {
  speakingProfile,
  validatedSpeakingResult,
  SPEAKING_CRITERIA,
} from './speaking-grading.util';

export const validSpeakingOutput = (score = 80) => ({
  audio_evaluated: true,
  overall_score: score,
  raw_score: 3,
  transcript: 'I prefer working in a team because we can share ideas.',
  detailed_feedback: 'Trả lời đúng câu hỏi, cần phát triển ví dụ.',
  criteria_scores: Object.fromEntries(
    SPEAKING_CRITERIA.map((key) => [key, score]),
  ),
  strengths: ['Nêu quan điểm rõ'],
  weaknesses: ['Thiếu ví dụ'],
  actionable_tips: ['Bổ sung một ví dụ'],
});

describe('Speaking acoustic grading contract', () => {
  it('preserves genuine zero scores', () => {
    const result = validatedSpeakingResult(
      validSpeakingOutput(0),
      'OPINION_RESPONSE',
    );
    expect(result.overall_score).toBe(0);
    expect(result.criteria_scores.pronunciation).toBe(0);
  });
  it.each([
    null,
    {},
    { ...validSpeakingOutput(), audio_evaluated: false },
    { ...validSpeakingOutput(), overall_score: 101 },
    { ...validSpeakingOutput(), overall_score: '80' },
    { ...validSpeakingOutput(), overall_score: NaN },
    { ...validSpeakingOutput(), criteria_scores: {} },
  ])('rejects incomplete, non-acoustic or invalid output %p', (value) => {
    expect(() => validatedSpeakingResult(value, 'OPINION_RESPONSE')).toThrow();
  });
  it('keeps TOEIC task bands distinct from diagnostic scores', () => {
    const result = validatedSpeakingResult(
      validSpeakingOutput(),
      'OPINION_RESPONSE',
      'TOEIC',
    );
    expect(result.raw_score).toBe(3);
    expect(result.max_score).toBe(5);
    expect(result.overall_score).toBe(60);
    expect(result.criteria_scores.pronunciation).toBe(80);
  });
  it('does not require spontaneous language diagnostics for read aloud', () => {
    const row = validSpeakingOutput();
    row.criteria_scores.grammatical_accuracy = null;
    row.criteria_scores.lexical_resource = null;
    expect(
      validatedSpeakingResult(row, 'READ_ALOUD').criteria_scores
        .grammatical_accuracy,
    ).toBeNull();
  });
  it('does not label shadowing as a TOEIC test task', () =>
    expect(() => speakingProfile('SHADOW_SPEAKING', 'TOEIC')).toThrow());
});
