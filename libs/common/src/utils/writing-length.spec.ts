import { writingLengthFacts, writingLengthClaimConflict } from './writing-length.util';

describe('Authoritative Writing word count', () => {
  const task = { student_submission: 'word '.repeat(54).trim(), min_words: 50, max_words: 80 };
  it('counts all submitted words independently of grammar quality', () => {
    expect(writingLengthFacts(task)).toEqual({ word_count: 54, min_words: 50, max_words: 80, length_status: 'WITHIN_RANGE' });
  });
  it('rejects explicit false minimum-length claims', () => {
    expect(writingLengthClaimConflict(task, ['Bài viết chưa đạt độ dài tối thiểu 50 từ.'])).toBe(true);
    expect(writingLengthClaimConflict(task, ['Bài viết chưa đủ 50 từ.'])).toBe(true);
  });
  it('does not confuse limited development with numerical length', () => {
    expect(writingLengthClaimConflict(task, ['Ý chưa phát triển đầy đủ; các câu còn rời rạc.'])).toBe(false);
  });
  it('permits valid below-minimum feedback for a genuinely short response', () => {
    expect(writingLengthFacts({ ...task, student_submission: 'A short response.' }).length_status).toBe('BELOW_MINIMUM');
    expect(writingLengthClaimConflict({ ...task, student_submission: 'A short response.' }, ['Bài viết chưa đủ 50 từ.'])).toBe(false);
  });
});
