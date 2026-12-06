import {
  resolvePronunciationAttemptEvaluation,
  sanitizePronunciationSessionExercise,
} from './pronunciation-practice.service';

describe('PronunciationPracticeService helpers', () => {
  describe('resolvePronunciationAttemptEvaluation', () => {
    const minimalPairExercise = {
      exercise_type: 'MINIMAL_PAIR_LISTEN',
      target_phonemes: ['/θ/', '/t/'],
      target_words: ['thin', 'tin'],
      target_ipa: '/θɪn/',
      correct_answer: 'thin',
      minimal_pair: {
        word_a: 'thin',
        word_b: 'tin',
        ipa_a: '/θɪn/',
        ipa_b: '/tɪn/',
        phoneme_contrast: '/θ/ vs /t/',
        audio_a: 'audio/vocabulary/us/thin.mp3',
        audio_b: 'audio/vocabulary/us/tin.mp3',
      },
    };

    it('maps wrong MINIMAL_PAIR_LISTEN answer to contrasting IPA phoneme and ignores English word in dto.actual_phoneme', () => {
      const res = resolvePronunciationAttemptEvaluation(minimalPairExercise, {
        user_selected_option: 'tin',
        user_guess: 'tin',
        actual_phoneme: 'tin',
      });
      expect(res.isCorrect).toBe(false);
      expect(res.expectedPhoneme).toBe('/θ/');
      expect(res.actualPhoneme).toBe('/t/');
    });

    it('maps reversed MINIMAL_PAIR_LISTEN (correct is word_b, user picks word_a)', () => {
      const reversed = {
        ...minimalPairExercise,
        correct_answer: 'tin',
        target_ipa: '/tɪn/',
      };
      const res = resolvePronunciationAttemptEvaluation(reversed, {
        user_selected_option: 'thin',
      });
      expect(res.isCorrect).toBe(false);
      expect(res.expectedPhoneme).toBe('/t/');
      expect(res.actualPhoneme).toBe('/θ/');
    });

    it('falls back to minimal_pair.phoneme_contrast when target_phonemes has fewer than 2 items', () => {
      const singleTarget = {
        ...minimalPairExercise,
        target_phonemes: ['/iː/'],
        correct_answer: 'sheep',
        minimal_pair: {
          word_a: 'sheep',
          word_b: 'ship',
          ipa_a: '/ʃiːp/',
          ipa_b: '/ʃɪp/',
          phoneme_contrast: '/iː/ vs /ɪ/',
        },
      };
      const res = resolvePronunciationAttemptEvaluation(singleTarget, {
        user_selected_option: 'ship',
      });
      expect(res.isCorrect).toBe(false);
      expect(res.expectedPhoneme).toBe('/iː/');
      expect(res.actualPhoneme).toBe('/ɪ/');
    });

    it('never records actualPhoneme when answer is correct', () => {
      const res = resolvePronunciationAttemptEvaluation(minimalPairExercise, {
        user_selected_option: 'thin',
        actual_phoneme: 'thin',
      });
      expect(res.isCorrect).toBe(true);
      expect(res.actualPhoneme).toBe('');
    });

    it('records IPA actualPhoneme on wrong PHONEME_LISTEN choice and rejects plain English words', () => {
      const phonemeListen = {
        exercise_type: 'PHONEME_LISTEN',
        target_phonemes: ['/iː/'],
        target_words: ['sheep'],
        target_ipa: '/ʃiːp/',
        correct_answer: '/iː/',
        options: ['/iː/', '/ɪ/', '/e/', '/æ/'],
      };

      const wrongIpa = resolvePronunciationAttemptEvaluation(phonemeListen, {
        user_selected_option: '/ɪ/',
      });
      expect(wrongIpa.isCorrect).toBe(false);
      expect(wrongIpa.expectedPhoneme).toBe('/iː/');
      expect(wrongIpa.actualPhoneme).toBe('/ɪ/');

      const wrongWord = resolvePronunciationAttemptEvaluation(phonemeListen, {
        user_selected_option: 'ship',
      });
      expect(wrongWord.isCorrect).toBe(false);
      expect(wrongWord.actualPhoneme).toBe('');
    });
  });

  describe('sanitizePronunciationSessionExercise', () => {
    it('strips correct_answer while preserving prompt_audio_url and prompt_tts_word for word_b', () => {
      const sanitized = sanitizePronunciationSessionExercise({
        _id: 'ex1',
        exercise_type: 'MINIMAL_PAIR_LISTEN',
        correct_answer: 'tin',
        minimal_pair: {
          word_a: 'thin',
          word_b: 'tin',
          ipa_a: '/θɪn/',
          ipa_b: '/tɪn/',
          phoneme_contrast: '/θ/ vs /t/',
          audio_a: 'audio/thin.mp3',
          audio_b: 'audio/tin.mp3',
        },
      });

      expect('correct_answer' in sanitized).toBe(false);
      expect(sanitized.prompt_audio_url).toBe('audio/tin.mp3');
      expect(sanitized.prompt_tts_word).toBe('tin');
    });

    it('preserves audio_id and sets prompt_tts_word from target_words on PHONEME_LISTEN', () => {
      const sanitized = sanitizePronunciationSessionExercise({
        _id: 'ex2',
        exercise_type: 'PHONEME_LISTEN',
        audio_id: '65f123456789abcdef123456',
        target_words: ['sheep'],
        options: ['/iː/', '/ɪ/', '/e/', '/æ/'],
        correct_answer: '/iː/',
      });

      expect('correct_answer' in sanitized).toBe(false);
      expect(sanitized.audio_id).toBe('65f123456789abcdef123456');
      expect(sanitized.prompt_tts_word).toBe('sheep');
    });
  });
});
