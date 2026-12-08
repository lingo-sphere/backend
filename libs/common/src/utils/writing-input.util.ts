import { BadRequestException } from '@nestjs/common';

export const MAX_WRITING_WORDS = 1000;
export type WritingInputIssue = 'EMPTY' | 'TOO_LONG' | 'NO_TEXT' | 'REPETITION' | 'NON_ENGLISH';
const vietnameseMarkers = new Set('tôi chúng mình đang không được những của với cho này việc làm người các một rất cũng để nhưng vì nên phải trong bài viết tiếng việt là và có ở đã sẽ muốn bạn tôi'.split(' '));
// A recognisable English fragment makes language uncertain: let the grader decide.
const englishMarkers = new Set('i the is are was were am be been will would should could because please dear regards work working my we our they their this that with have has and but for from in on at it you your can do not to of'.split(' '));
const messages: Record<WritingInputIssue, string> = {
  EMPTY: 'Bài viết đang trống. Hãy nhập nội dung tiếng Anh trước khi gửi chấm.',
  TOO_LONG: `Bài viết vượt quá giới hạn tối đa ${MAX_WRITING_WORDS} từ. Hãy rút gọn nội dung trước khi gửi chấm.`,
  NO_TEXT: 'Bài viết chỉ có số, ký hiệu, emoji hoặc đường dẫn. Hãy nhập nội dung tiếng Anh để làm bài.',
  REPETITION: 'Nội dung chỉ là ký tự hoặc từ lặp lại. Hãy nhập câu trả lời tiếng Anh có ý nghĩa.',
  NON_ENGLISH: 'Nội dung hiện chưa có phần tiếng Anh để đánh giá. Hãy viết câu trả lời bằng tiếng Anh.',
};

/** Conservative, local-only checks. No language model, dictionary grading or minimum-word gate.
 * The original text is never changed; normalization is only for inspection.
 * Passing means "not certainly invalid", NOT proof of English or relevance.
 */
export function writingInputIssue(value: unknown): WritingInputIssue | null {
  if (typeof value !== 'string') return 'EMPTY';
  if (value.length > 20000) return 'TOO_LONG';
  const text = value.normalize('NFC').replace(/[\p{Cf}\p{Cc}]/gu, ' ').trim();
  if (!text) return 'EMPTY';
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  if (wordCount > MAX_WRITING_WORDS) return 'TOO_LONG';
  const withoutLinks = text.replace(/\b(?:https?:\/\/|www\.)\S+/giu, ' ');
  const letters = withoutLinks.match(/\p{L}/gu) || [];
  if (!letters.length) return 'NO_TEXT';
  // Only all-identical letters or a single repeated token are rejected; arbitrary
  // Latin strings, bad grammar, repeated ideas and on-topic injection quotes need AI.
  if (letters.length >= 32 && new Set(letters.map(letter => letter.toLowerCase())).size === 1) return 'REPETITION';
  const tokens = withoutLinks.toLowerCase().match(/\p{L}[\p{L}\p{M}]*/gu) || [];
  if (tokens.length >= 12 && new Set(tokens).size === 1) return 'REPETITION';
  if (tokens.length === 1 && tokens[0].length >= 32) {
    const token = tokens[0];
    for (let width = 2; width <= 8 && width <= token.length / 8; width++) {
      if (token.length % width === 0 && token.slice(0, width).repeat(token.length / width) === token) return 'REPETITION';
    }
  }
  if (!/\p{Script=Latin}/u.test(withoutLinks)) return 'NON_ENGLISH';
  // Never treat the mere presence of Vietnamese diacritics/names as invalid.
  // This narrow rule catches clear accented Vietnamese prose, not romanized
  // Japanese/Chinese, unaccented Vietnamese or ambiguous mixed-language answers.
  if (tokens.length >= 6 && !tokens.some(token => englishMarkers.has(token))) {
    const marked = tokens.filter(token => /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/u.test(token));
    const distinctMarkers = new Set(tokens.filter(token => vietnameseMarkers.has(token)));
    if (distinctMarkers.size >= 4 && marked.length / tokens.length >= 0.3) return 'NON_ENGLISH';
  }
  return null;
}

export function assertWritingInput(value: unknown): void {
  const issue = writingInputIssue(value);
  if (issue) throw new BadRequestException(`${messages[issue]} Chưa gọi AI và chưa trừ lượt chấm.`);
}
