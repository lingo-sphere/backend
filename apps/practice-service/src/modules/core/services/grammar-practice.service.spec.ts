import { countGrammarAnsweredQuestions } from './grammar-practice.service';

describe('countGrammarAnsweredQuestions', () => {
  it('counts draft answers even when grammar_checked is empty', () => {
    expect(
      countGrammarAnsweredQuestions({
        answers: { '0': 'A', '1': 'goes', '2': '   ' },
        grammar_checked: {},
        total_questions: 10,
      }),
    ).toBe(2);
  });

  it('unions draft answers and checked answers without double-counting', () => {
    expect(
      countGrammarAnsweredQuestions({
        answers: { '0': 'A', '1': 'B', '2': 'C' },
        grammar_checked: { '0': { is_correct: true }, '3': { is_correct: false } },
        total_questions: 10,
      }),
    ).toBe(4);
  });

  it('caps answered count at total_questions', () => {
    expect(
      countGrammarAnsweredQuestions({
        answers: { '0': 'A', '1': 'B', '2': 'C', '3': 'D' },
        grammar_checked: { '4': { is_correct: true } },
        total_questions: 3,
      }),
    ).toBe(3);
  });

  it('returns 0 when both answers and grammar_checked are missing', () => {
    expect(
      countGrammarAnsweredQuestions({
        answers: null,
        grammar_checked: null,
        total_questions: 10,
      }),
    ).toBe(0);
  });
});
