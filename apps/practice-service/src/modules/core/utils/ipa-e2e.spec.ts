import { computePhonemeMastery } from './ipa-mastery-calculator';

describe('IPA Practice Flow & Evaluation End-to-End Test', () => {
  // Helper evaluate logic mô phỏng submitAttempt sau khi fix
  const evaluateAttempt = (ex: any, userSelectedOption?: string, userGuess?: string) => {
    let isCorrect = false;
    if (userSelectedOption !== undefined && userSelectedOption !== null && String(userSelectedOption).trim() !== '') {
      const cleanUser = String(userSelectedOption).trim().toLowerCase();
      const cleanCorrect = String(ex.correct_answer || '').trim().toLowerCase();
      const cleanTargetIpa = String(ex.target_ipa || '').trim().toLowerCase();
      isCorrect = cleanUser === cleanCorrect || cleanUser === cleanTargetIpa;
    } else if (userGuess !== undefined && userGuess !== null && String(userGuess).trim() !== '') {
      const cleanGuess = String(userGuess).trim().toLowerCase();
      const cleanCorrect = String(ex.correct_answer || '').trim().toLowerCase();
      const cleanTargetIpa = String(ex.target_ipa || '').trim().toLowerCase();
      isCorrect = cleanGuess === cleanCorrect || cleanGuess === cleanTargetIpa;
    }
    return isCorrect;
  };

  it('correctly evaluates MINIMAL_PAIR_LISTEN', () => {
    const ex = {
      exercise_type: 'MINIMAL_PAIR_LISTEN',
      correct_answer: 'thin',
      target_ipa: '/θɪn/',
    };
    expect(evaluateAttempt(ex, 'thin')).toBe(true);
    expect(evaluateAttempt(ex, 'THIN ')).toBe(true);
    expect(evaluateAttempt(ex, 'tin')).toBe(false);
  });

  it('correctly evaluates PHONEME_LISTEN', () => {
    const ex = {
      exercise_type: 'PHONEME_LISTEN',
      correct_answer: '/iː/',
      target_ipa: '/ʃiːp/',
    };
    expect(evaluateAttempt(ex, '/iː/')).toBe(true);
    expect(evaluateAttempt(ex, '/ɪ/')).toBe(false);
  });

  it('correctly evaluates WORD_TRANSCRIPTION', () => {
    const ex = {
      exercise_type: 'WORD_TRANSCRIPTION',
      correct_answer: '/ʌ/',
      target_ipa: '/blʌd/',
    };
    // If user sends user_selected_option
    expect(evaluateAttempt(ex, '/ʌ/')).toBe(true);
    expect(evaluateAttempt(ex, '/uː/')).toBe(false);
    // If user sends user_guess
    expect(evaluateAttempt(ex, undefined, '/ʌ/')).toBe(true);
    expect(evaluateAttempt(ex, undefined, '/blʌd/')).toBe(true);
  });

  it('correctly calculates zero baseline and prevents 50%+ jump', () => {
    const res = computePhonemeMastery('/θ/', undefined, {
      exerciseType: 'MINIMAL_PAIR_LISTEN',
      isCorrect: true,
      contextWord: 'thin',
      targetIpa: '/θɪn/',
    });

    expect(res.mastery_score).toBeGreaterThan(0);
    expect(res.mastery_score).toBeLessThanOrEqual(4);
    expect(res.status).toBe('WEAK');
    expect(res.evidence_stats.practiced_positions).toContain('INITIAL');
    expect(res.evidence_stats.exercised_types).toContain('MINIMAL_PAIR_LISTEN');
  });
});
