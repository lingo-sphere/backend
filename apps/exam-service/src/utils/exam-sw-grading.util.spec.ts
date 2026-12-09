import {
  calculateExamSkillSectionScore,
  classifyExamAnswerForAi,
  extractAudioMimeType,
  extractExamPictureKeywords,
  extractExamReadAloudReference,
  inferExamSpeakingExerciseType,
  inferExamWritingExerciseType,
  isImageMediaRef,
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
    it('detects all TOEIC Speaking and Writing prompt types accurately', () => {
      expect(inferExamSpeakingExerciseType('[Read a text aloud] Read the following announcement aloud.\n\n"Welcome to the summit."')).toBe('READ_ALOUD');
      expect(extractExamReadAloudReference('[Read a text aloud] Read the following announcement aloud.\n\n"Welcome to the annual technology summit in Tokyo."')).toBe('Welcome to the annual technology summit in Tokyo.');
      expect(inferExamSpeakingExerciseType('[Describe a picture] Look at the image provided and describe everything you see in detail.', true)).toBe('DESCRIBE_PICTURE');
      expect(inferExamSpeakingExerciseType('[Respond to questions using information provided] Look at the schedule for the summit:')).toBe('RESPOND_USING_INFORMATION');
      expect(inferExamSpeakingExerciseType('[Propose a solution] Listen to the voicemail from Mr. Anderson and propose a solution.')).toBe('OPINION_RESPONSE');
      expect(inferExamSpeakingExerciseType('Do you agree or disagree that remote work improves productivity?')).toBe('OPINION_RESPONSE');
      expect(inferExamSpeakingExerciseType('Where is the meeting held and who will attend?')).toBe('ANSWER_QUESTION');
      expect(inferExamWritingExerciseType('[Write a sentence based on a picture] Write ONE complete sentence using keywords: "passenger / wait".', true)).toBe('DESCRIBE_PICTURE');
      expect(extractExamPictureKeywords('[Write a sentence based on a picture] Write ONE complete sentence using the two provided keywords: "passenger / wait".')).toEqual(['passenger', 'wait']);
      expect(inferExamWritingExerciseType('Write an email to customer support requesting a refund.')).toBe('WRITE_EMAIL');
      expect(inferExamWritingExerciseType('Some people prefer working in large companies. Discuss.')).toBe('EXPRESS_OPINION');
      expect(isImageMediaRef('courses/foo/part1_cafe.jpg')).toBe(true);
      expect(isImageMediaRef('exam-question-audio/q41_read_aloud.mp3')).toBe(false);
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
