import { analyzeSpeakingAudioQuality } from './speaking-audio-quality.util';
import { confirmedSilentCourseAudio, courseSilentSpeakingResult } from './course-silent-speaking.util';
import { currentSpeakingTask } from './speaking-calibration.util';
import { validatedSpeakingResult } from './speaking-grading.util';
import { courseGradingRetry } from './course-grading-retry.util';
import { aggregateCourseScores } from '../../../../apps/progress-service/src/services/course-assessment.util';

describe('AI-first course assessment', () => {
  const silent = analyzeSpeakingAudioQuality(Buffer.alloc(32000));
  const task = (exercise_type = 'OPINION_RESPONSE', grading_standard = 'PRACTICAL') => currentSpeakingTask({
    exercise_type, grading_standard, task_prompt: 'Explain your answer to the question.',
    reference_text: 'Read this sentence aloud.', course_grading_policy: 'course-evidence-v1',
  });

  it.each(['OPINION_RESPONSE', 'ANSWER_QUESTION', 'READ_ALOUD'])('grades confirmed silent %s as zero with auditable local evidence', type => {
    for (const standard of ['PRACTICAL', 'TOEIC']) {
      const input = task(type, standard);
      const output = validatedSpeakingResult(courseSilentSpeakingResult(input, silent, 'a'.repeat(64)), type, standard, input);
      expect(output.overall_score).toBe(0);
      expect(output.task_assessment.outcome).toBe('UNGRADABLE');
      expect((output as any).course_task_verification.verified).toBe(true);
      expect((output as any).assessment_method).toBe('LOCAL_SILENCE_ANALYSIS');
      expect((output as any).azure_assessments).toBeUndefined();
    }
  });

  it('does not convert corrupted audio, weak recognition, or provider errors into a zero', () => {
    expect(confirmedSilentCourseAudio(undefined)).toBe(false);
    expect(confirmedSilentCourseAudio({ ...silent, rejection_reason: 'SEVERE_CLIPPING_DISTORTION' })).toBe(false);
    expect(confirmedSilentCourseAudio({ ...silent, active_speech_frames: 1 })).toBe(false);
    expect(confirmedSilentCourseAudio({ ...silent, rms_dbfs: -20 })).toBe(false);
    const result = courseSilentSpeakingResult(task(), silent, 'a'.repeat(64));
    expect(() => validatedSpeakingResult({ ...result, overall_score: 50 }, 'OPINION_RESPONSE', 'PRACTICAL', task())).toThrow();
  });

  it.each(['COURSE_TASK_REVIEW_REQUIRED', 'SPEAKING_AUDIO_REVIEW_REQUIRED', 'COURSE_ASSESSMENT_UNRESOLVED', 'AI_TIMEOUT', 'PROVIDER_UNAVAILABLE'])(
    'keeps %s in the AI retry queue even after three attempts', code => {
      for (const attempt of [1, 3, 8]) {
        const retry = courseGradingRetry(code, attempt, 1000);
        expect(retry.status).toBe('PENDING');
        expect(retry.next_grading_at.getTime()).toBeGreaterThan(1000);
        expect(retry.grading_error).not.toMatch(/chuyển.*giáo viên/);
      }
    });

  it('counts zero Speaking and Writing as completed grades and follows the course pass/fail rules', () => {
    const snapshot: any = { required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
      weights: { LISTENING: 1, READING: 1, SPEAKING: 1, WRITING: 1 }, passing_score: 80, minimum_scores: {} };
    const result = aggregateCourseScores(snapshot, { LISTENING: 20, READING: 20, SPEAKING: 0, WRITING: 0 });
    expect(result).toEqual({ score: 10, is_passed: false, missing_skills: [] });
    expect(aggregateCourseScores(snapshot, { LISTENING: 90, READING: 90, SPEAKING: 90, WRITING: 90 }).is_passed).toBe(true);
  });
});
