import {
  calculateExamSkillSectionScore,
  classifyExamAnswerForAi,
  extractAudioMimeType,
  inferExamSpeakingExerciseType,
  inferExamWritingExerciseType,
} from './exam-sw-grading.util';

describe('exam-sw-grading.util', () => {
  describe('classifyExamAnswerForAi', () => {
    it('routes SPEAKING notes without audio to SPEAKING_NO_AUDIO instead of WRITING_TEXT', () => {
      expect(
        classifyExamAnswerForAi({
          section: 'SPEAKING',
          rawSelected: 'This is my speaking outline with more than 15 characters',
          partNumber: 8,
          correctOption: '',
        }),
      ).toBe('SPEAKING_NO_AUDIO');
    });

    it('routes SPEAKING audio data URLs to SPEAKING_AUDIO', () => {
      expect(
        classifyExamAnswerForAi({
          section: 'SPEAKING',
          rawSelected: 'data:audio/mp4;base64,AAAAIGZ0eXBpc29t',
          partNumber: 8,
        }),
      ).toBe('SPEAKING_AUDIO');
    });

    it('evaluates short WRITING responses (<= 15 chars) instead of skipping them', () => {
      expect(
        classifyExamAnswerForAi({
          section: 'WRITING',
          rawSelected: 'I agree.',
          partNumber: 9,
        }),
      ).toBe('WRITING_TEXT');
    });

    it('never sends objective LISTENING/READING MCQ answers to AI', () => {
      expect(
        classifyExamAnswerForAi({
          section: 'READING',
          rawSelected: 'A',
          partNumber: 5,
          correctOption: 'B',
        }),
      ).toBe('NONE');
    });
  });

  describe('extractAudioMimeType', () => {
    it('extracts audio mime type from data URI and falls back to audio/webm', () => {
      expect(extractAudioMimeType('data:audio/mp4;base64,AAAA')).toBe('audio/mp4');
      expect(extractAudioMimeType('data:audio/wav;base64,UklGR')).toBe('audio/wav');
      expect(extractAudioMimeType('blob:https://app.local/123')).toBe('audio/webm');
    });
  });

  describe('inferExamSpeakingExerciseType & inferExamWritingExerciseType', () => {
    it('detects opinion speaking prompts and email writing prompts', () => {
      expect(inferExamSpeakingExerciseType('Do you agree or disagree that remote work improves productivity?')).toBe('OPINION_RESPONSE');
      expect(inferExamSpeakingExerciseType('Where is the meeting held and who will attend?')).toBe('ANSWER_QUESTION');
      expect(inferExamWritingExerciseType('Write an email to customer support requesting a refund.')).toBe('WRITE_EMAIL');
      expect(inferExamWritingExerciseType('Some people prefer working in large companies. Discuss.')).toBe('EXPRESS_OPINION');
    });
  });

  describe('calculateExamSkillSectionScore', () => {
    it('divides AI scores over ALL questions in the section (including skipped questions) using TOEIC 0-200 steps of 10', () => {
      // 2 speaking questions total: 1 answered with 80/100, 1 skipped -> avg 40% -> 80/200
      expect(
        calculateExamSkillSectionScore({
          aiScores: [80],
          totalQuestionsInSection: 2,
          answeredQuestionsInSection: 1,
          failedAiCount: 0,
        }),
      ).toEqual({ raw_score: 40, scaled_score: 80 });
    });

    it('returns undefined when learner answered S/W questions and ALL AI evaluations failed (no fake score)', () => {
      expect(
        calculateExamSkillSectionScore({
          aiScores: [],
          totalQuestionsInSection: 1,
          answeredQuestionsInSection: 1,
          failedAiCount: 1,
        }),
      ).toEqual({});
    });

    it('returns 0 when learner skipped all questions in that section', () => {
      expect(
        calculateExamSkillSectionScore({
          aiScores: [],
          totalQuestionsInSection: 2,
          answeredQuestionsInSection: 0,
          failedAiCount: 0,
        }),
      ).toEqual({ raw_score: 0, scaled_score: 0 });
    });
  });
});
