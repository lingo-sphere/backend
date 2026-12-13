jest.mock('@libs/common/src', () => ({ OutboxService: class {}, isStaffRole: () => true }));
jest.mock('@libs/config/src', () => ({ DiscoveryClientService: class {}, DiscoveryHttpError: class extends Error {} }));
jest.mock('./course-progress.service', () => ({ CourseProgressService: class {} }));
jest.mock('./assessment-progress.service', () => ({ AssessmentProgressService: class {} }));
jest.mock('@libs/common/src/independent-grading/independent-grading.service', () => ({ IndependentGradingService: class {} }));

import { SkillSubmissionService } from './skill-submission.service';
import { CourseAssessmentService } from './course-assessment.service';
import { currentSpeakingTask } from '@libs/common/src/utils/speaking-calibration.util';
import { courseSilentSpeakingResult } from '@libs/common/src/utils/course-silent-speaking.util';
import { analyzeSpeakingAudioQuality } from '@libs/common/src/utils/speaking-audio-quality.util';
import { WRITING_CRITERIA, WRITING_PROMPT_VERSION } from '@libs/common/src/utils/writing-grading.util';

const silent = analyzeSpeakingAudioQuality(Buffer.alloc(32000));
const speakingTask = currentSpeakingTask({ exercise_type: 'OPINION_RESPONSE', grading_standard: 'PRACTICAL',
  task_prompt: 'Discuss remote work.', course_grading_policy: 'course-evidence-v1' });
const writingTask = { exercise_type: 'EXPRESS_OPINION', grading_standard: 'PRACTICAL',
  grading_version: 'writing-v4', task_prompt: 'Discuss remote work.', course_grading_policy: 'course-evidence-v1' };

function harness(skill = 'SPEAKING', fail = false, status = 'PENDING', extra: any = {}) {
  let row: any = { _id: 'submission', user_id: 'learner', course_id: 'course', session_id: 'session', skill,
    status, grading_owner: 'AI', grading_retry_count: 4, submitted_at: new Date(Date.now() - 3600000),
    ai_deadline_at: new Date(Date.now() - 3000000), audio_url: '/media/stream/recording',
    recording_refs: [{ media_id: 'recording', turn_number: 0 }], essay_text: 'xyzxyz',
    task_snapshot: skill === 'SPEAKING' ? speakingTask : writingTask, ...extra };
  const matches = (filter: any) => (!filter.grading_token || filter.grading_token === row.grading_token) &&
    (!filter.status || (typeof filter.status === 'string' ? filter.status === row.status : filter.status.$in.includes(row.status))) &&
    (filter.teacher_claimed_by !== null || !row.teacher_claimed_by);
  const write = (filter: any, update: any) => {
    if (!matches(filter)) return false;
    row = { ...row, ...update.$set };
    for (const [key, value] of Object.entries(update.$inc || {})) row[key] = (row[key] || 0) + Number(value);
    for (const [key, value] of Object.entries(update.$push || {})) row[key] = [...(row[key] || []), value];
    for (const [key, value] of Object.entries(update.$pull || {})) row[key] = (row[key] || []).filter((item: any) => item.event_id !== (value as any).event_id);
    return true;
  };
  const model: any = {
    findOne: jest.fn(async () => ({ ...row })), findById: jest.fn(async () => ({ ...row })),
    findOneAndUpdate: jest.fn(async (filter, update) => write(filter, update) ? { ...row } : null),
    updateOne: jest.fn(async (filter, update) => ({ modifiedCount: write(filter, update) ? 1 : 0 })),
  };
  const finalizeReadySession = jest.fn().mockResolvedValue(undefined);
  const createEvent = jest.fn().mockResolvedValue(undefined);
  const assessment: any = { getSession: jest.fn(), refreshReviewedResult: jest.fn().mockResolvedValue(undefined) };
  const discovery: any = { callService: jest.fn(async (_service, endpoint) => {
    if (endpoint.includes('/submitted-recordings/read')) return { data: Buffer.alloc(240).toString('base64'), mime_type: 'audio/webm' };
    if (fail) return { status: 'FAILED', error_message: skill === 'SPEAKING' ? 'SPEAKING_AUDIO_REVIEW_REQUIRED' : 'TASK_ASSESSMENT_UNRESOLVED' };
    const zeroWriting = { task_assessment: { outcome: 'OFF_TOPIC', reason: 'Bài viết không đáp ứng yêu cầu của đề bài.',
      requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] },
      grammar_errors: [], learning_observations: [], strengths: [], weaknesses: ['Không trả lời đề bài.'], actionable_tips: ['Viết đúng yêu cầu đề.'],
      criteria_scores: Object.fromEntries(WRITING_CRITERIA.map(key => [key, 0])),
      criteria_bands: Object.fromEntries(WRITING_CRITERIA.map(key => [key, 'B0'])),
      criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map(key => [key, { comment: 'Không có nội dung có nghĩa.', evidence: [] }])),
      raw_score: null, score_reason: 'Không có nội dung có nghĩa.', improved_version: 'xyzxyz' };
    return { _id: 'evaluation', status: 'COMPLETED', prompt_id: WRITING_PROMPT_VERSION, model_id: 'test-grader',
      output_data: skill === 'SPEAKING' ? courseSilentSpeakingResult(speakingTask, silent, 'a'.repeat(64))
        : { ...zeroWriting, course_task_verification: { verified: true } } };
  }) };
  const service = new SkillSubmissionService(model, {} as any, {} as any, { createEvent } as any,
    discovery, assessment, { resolveCourseIdForUser: async () => 'course' } as any,
    { finalizeReadySession } as any);
  return { service, model, row: () => row, finalizeReadySession, createEvent, assessment };
}

describe('automatic course Speaking/Writing grading', () => {
  it.each([
    [new Error('AZURE_TIMEOUT'), 'AZURE_TIMEOUT'],
    [{ message: 'AZURE_TIMEOUT' }, 'AZURE_TIMEOUT'],
    ['AZURE_TIMEOUT', 'AZURE_TIMEOUT'],
    [null, 'PROVIDER_UNAVAILABLE'],
    [{ message: 42 }, 'PROVIDER_UNAVAILABLE'],
  ])('safely extracts the retry code from an unknown error (%p)', async (failure, expectedCode) => {
    const test = harness();
    (test.service as any).discoveryClientService.callService.mockRejectedValue(failure);
    const result = await (test.service as any).gradeSubmission('submission');
    expect(result.status).toBe('PENDING');
    expect(test.row().grading_error_code).toBe(expectedCode);
    expect(test.row().final_score).toBeNull();
  });

  it('sends the prefetched Speaking picture and plain prompt together without loading or updating metadata twice', async () => {
    const test = harness('SPEAKING', true, 'PENDING', {
      task_snapshot: currentSpeakingTask({ exercise_type: 'DESCRIBE_PICTURE', grading_standard: 'PRACTICAL',
        task_prompt: '<p>Describe the picture.</p>', prompt_file_url: '/media/stream/picture' }),
    });
    const image = { data: 'cGljdHVyZQ==', mime_type: 'image/png' };
    const loadImage = jest.spyOn(test.service as any, 'loadTaskImage').mockResolvedValue(image);
    await (test.service as any).gradeSubmission('submission');
    const discovery = (test.service as any).discoveryClientService;
    const evaluationCall = discovery.callService.mock.calls.find((args: any[]) => args[1].includes('/ai/evaluations/evaluate/'));
    expect(evaluationCall[2].body.input_data).toMatchObject({
      task_image: image, task_prompt: 'Describe the picture.',
    });
    expect(loadImage).toHaveBeenCalledTimes(1);
    const metadataUpdates = test.model.updateOne.mock.calls.filter((args: any[]) => args[1].$set?.['task_snapshot.grading_version']);
    expect(metadataUpdates).toHaveLength(1);
  });

  it.each(['SPEAKING', 'WRITING'])('stores a validated zero for %s and finalizes course progress without a teacher', async skill => {
    const test = harness(skill);
    const result = await (test.service as any).gradeSubmission('submission');
    expect(result.status).toBe('AI_GRADED');
    expect(result.final_score).toBe(0);
    expect(test.finalizeReadySession).toHaveBeenCalledWith('session');
    expect(test.createEvent).toHaveBeenCalled();
    expect(test.model.findOneAndUpdate.mock.calls[0][1].$set.ai_deadline_at.getTime()).toBeGreaterThan(Date.now());
  });

  it.each(['SPEAKING', 'WRITING'])('keeps provider/evidence failures for %s in AI retry with the frozen input preserved', async skill => {
    const test = harness(skill, true);
    const result = await (test.service as any).gradeSubmission('submission');
    expect(result.status).toBe('PENDING');
    expect(result.grading_retry_count).toBe(5);
    expect(result.ai_deadline_at).toBeNull();
    expect(result.final_score).toBeNull();
    expect(result.audio_url).toBe('/media/stream/recording');
    expect(result.essay_text).toBe('xyzxyz');
    expect(test.finalizeReadySession).not.toHaveBeenCalled();
  });

  it('restores old unclaimed automatic teacher handoffs into the AI queue', async () => {
    const test = harness('SPEAKING', false, 'WAITING_TEACHER', { grading_owner: 'TEACHER' });
    const result = await test.service.getSkillSubmission('learner', 'course', 'session', 'SPEAKING');
    expect(result.status).toBe('PENDING');
    expect(result.grading_owner).toBe('AI');
    expect(result.teacher_handoff_reason).toBeNull();
  });

  it('preserves an actively claimed teacher review', async () => {
    const test = harness('SPEAKING', false, 'TEACHER_GRADING', { teacher_claimed_by: 'teacher' });
    const result = await test.service.getSkillSubmission('learner', 'course', 'session', 'SPEAKING');
    expect(result.status).toBe('TEACHER_GRADING');
    expect(test.model.updateOne).not.toHaveBeenCalled();
  });

  it('does not let an expired worker requeue a submission owned by a newer AI worker', async () => {
    const test = harness('SPEAKING', false, 'PROCESSING', { grading_token: 'new-worker' });
    await (test.service as any).requeueForAi('submission', 'AI_TIMEOUT', 'old-worker');
    expect(test.row().status).toBe('PROCESSING');
    expect(test.row().grading_token).toBe('new-worker');
  });

  it('does not postpone an already scheduled retry every time recovery scans old submissions', async () => {
    const scheduled = new Date(Date.now() + 60000);
    const test = harness('WRITING', true, 'PENDING', { next_grading_at: scheduled, ai_deadline_at: null });
    test.model.updateMany = test.model.updateOne;
    test.model.find = () => ({ select: () => ({ limit: () => ({ lean: async () => [] }) }) });
    await (test.service as any).recoverPending();
    await (test.service as any).recoverPending();
    expect(test.row().next_grading_at).toEqual(scheduled);
    expect(test.row().status).toBe('PENDING');
  });

  it('recomputes a completed chapter and unlocks the next chapter after a teacher corrects an AI grade', async () => {
    const session: any = { _id: 'session', user_id: 'learner', module_id: 'module', test_type: 'challenge',
      result: { skill_scores: { LISTENING: 90, READING: 90, SPEAKING: 0, WRITING: 90 } },
      assessment_snapshot: { required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
        weights: { LISTENING: 1, READING: 1, SPEAKING: 1, WRITING: 1 }, passing_score: 80, minimum_scores: {} } };
    const progress: any = { attempts: [{ attempt_id: 'session', test_type: 'challenge', score: 68, is_passed: false }],
      order_index: 1, save: jest.fn() };
    const sessions: any = { findOneAndUpdate: jest.fn(async () => session), findOne: jest.fn(async () => session),
      updateOne: jest.fn(async () => ({ matchedCount: 1 })) };
    const submissions: any = { find: () => ({ lean: async () => [
      { skill: 'SPEAKING', final_score: 90, status: 'TEACHER_REVIEWED' }, { skill: 'WRITING', final_score: 90, status: 'AI_GRADED' },
    ] }) };
    const modules: any = { findOne: async () => progress, updateOne: jest.fn() };
    const service = new CourseAssessmentService(sessions, submissions, {} as any, modules);
    await service.refreshReviewedResult({ session_id: 'session', user_id: 'learner', course_id: 'course' } as any);
    expect(progress.challenge_score).toBe(90);
    expect(progress.status).toBe('COMPLETED');
    expect(modules.updateOne).toHaveBeenCalledWith(expect.objectContaining({ order_index: 2, status: 'LOCKED' }), { $set: { status: 'IN_PROGRESS' } });
  });

  it('keeps an existing chapter unlock after teacher corrections change a passing result to failing', async () => {
    const grantedAt = new Date('2026-12-12T10:00:00Z');
    const session: any = { _id: 'session', user_id: 'learner', module_id: 'module', test_type: 'challenge',
      result: { skill_scores: { LISTENING: 90, READING: 90, SPEAKING: 90, WRITING: 90 } },
      assessment_snapshot: { required: ['LISTENING', 'READING', 'SPEAKING', 'WRITING'],
        weights: { LISTENING: 1, READING: 1, SPEAKING: 1, WRITING: 1 }, passing_score: 80, minimum_scores: {} } };
    const progress: any = { status: 'COMPLETED', completed_at: grantedAt,
      attempts: [{ attempt_id: 'session', test_type: 'challenge', score: 90, is_passed: true }], order_index: 1, save: jest.fn() };
    const sessions: any = { findOneAndUpdate: async () => session, findOne: async () => session,
      updateOne: jest.fn(async () => ({ matchedCount: 1 })) };
    const submissions: any = { find: () => ({ lean: async () => [
      { skill: 'SPEAKING', final_score: 30, status: 'TEACHER_REVIEWED' }, { skill: 'WRITING', final_score: 90, status: 'AI_GRADED' },
    ] }) };
    const modules: any = { findOne: async () => progress, updateOne: jest.fn() };
    const service = new CourseAssessmentService(sessions, submissions, {} as any, modules);
    await service.refreshReviewedResult({ session_id: 'session', user_id: 'learner', course_id: 'course' } as any);
    expect(progress.status).toBe('IN_PROGRESS');
    expect(progress.attempts[0].is_passed).toBe(false);
    expect(progress.is_passed_by_challenge).toBe(false);
    expect(progress.next_chapter_unlocked_at).toEqual(grantedAt);
    expect(modules.updateOne).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'learner', course_id: 'course', order_index: 2, status: 'LOCKED' }),
      { $set: { status: 'IN_PROGRESS' } });
    await service.refreshReviewedResult({ session_id: 'session', user_id: 'learner', course_id: 'course' } as any);
    expect(progress.next_chapter_unlocked_at).toEqual(grantedAt);
  });

  it.each(['SPEAKING', 'WRITING'])('queues a score-difference notification after a direct %s review', async skill => {
    const test = harness(skill, false, 'AI_GRADED', { ai_score: 90, final_score: 90,
      task_snapshot: { task_prompt: 'Discuss your plans.', exercise_type: 'OPINION_RESPONSE', grading_standard: 'PRACTICAL' } });
    await test.service.teacherReviewSubmission('submission', 'teacher', 'Teacher', {
      expected_revision: 0, decision: 'ADJUST', teacher_score: 50, teacher_feedback: 'Cần bổ sung nội dung trả lời.',
    } as any);
    const notifications = test.createEvent.mock.calls.filter(args => args[0] === 'notification_queue');
    expect(notifications).toHaveLength(1);
    expect(notifications[0][2]).toMatchObject({ user_id: 'learner', course_id: 'course', skill, ai_score: 90,
      teacher_score: 50, opened_chapters_preserved: true, event_id: 'course-grade-adjusted:submission:r1' });
    expect(test.row().grade_change_notifications).toEqual([]);
    expect(test.row().final_score).toBe(50);
  });

  it('queues the same notification through independent grading and does not duplicate it on delivery replay', async () => {
    const test = harness('SPEAKING', false, 'AI_GRADED', { ai_score: 90, final_score: 90 });
    const job: any = { _id: 'job', grading_status: 'FINALIZED', source_key: 'COURSE_SKILL:submission', context: { id: 'submission', ai_score: 90 },
      consensus: { method: 'SINGLE_TEACHER', score: 50, selected_reviewers: ['teacher'], finalized_at: new Date(), feedback: 'Bài nói chưa đáp ứng đủ đề.' }, votes: [] };
    await test.service.applyIndependentDecision(job);
    await test.service.applyIndependentDecision(job);
    expect(test.createEvent.mock.calls.filter(args => args[0] === 'notification_queue')).toHaveLength(1);
    expect(test.row().grading_comparison.absolute_delta_points).toBe(40);
  });

  it('keeps the notification durable when the outbox is unavailable and retries with the original review facts', async () => {
    const test = harness('SPEAKING', false, 'AI_GRADED', { ai_score: 90, final_score: 90,
      task_snapshot: { task_prompt: 'Discuss your plans.', exercise_type: 'OPINION_RESPONSE', grading_standard: 'PRACTICAL' } });
    test.createEvent.mockImplementation(async queue => { if (queue === 'notification_queue') throw new Error('Outbox unavailable'); });
    await test.service.teacherReviewSubmission('submission', 'teacher', 'Teacher', {
      expected_revision: 0, decision: 'ADJUST', teacher_score: 40, teacher_feedback: 'Chưa đạt yêu cầu.',
    } as any);
    expect(test.row().status).toBe('TEACHER_REVIEWED');
    expect(test.row().grade_change_notifications).toHaveLength(1);
    test.createEvent.mockResolvedValue(undefined);
    test.model.find = () => ({ select: () => ({ limit: () => ({ lean: async () => [test.row()] }) }) });
    await (test.service as any).recoverGradeChangeNotifications();
    expect(test.row().grade_change_notifications).toEqual([]);
    const deliveries = test.createEvent.mock.calls.filter(args => args[0] === 'notification_queue');
    expect(deliveries.map(args => args[2].event_id)).toEqual(['course-grade-adjusted:submission:r1', 'course-grade-adjusted:submission:r1']);
    expect(deliveries[1][2].ai_score).toBe(90);
    expect(deliveries[1][2].teacher_score).toBe(40);
  });

  it('does not notify when a review is within the existing five-point tolerance', async () => {
    const test = harness('SPEAKING', false, 'AI_GRADED', { ai_score: 90, final_score: 90,
      task_snapshot: { task_prompt: 'Discuss your plans.', exercise_type: 'OPINION_RESPONSE', grading_standard: 'PRACTICAL' } });
    await test.service.teacherReviewSubmission('submission', 'teacher', 'Teacher', { expected_revision: 0, decision: 'ADJUST', teacher_score: 85 } as any);
    expect(test.createEvent.mock.calls.filter(args => args[0] === 'notification_queue')).toHaveLength(0);
    expect(test.row().final_score).toBe(85);
  });

  it.each([true, false])('uses actual AI grades for an S/W-only test (both skills ready: %s)', async bothReady => {
    const session: any = { _id: 'a'.repeat(24), user_id: 'learner', module_id: 'module', test_type: 'challenge',
      status: 'IN_PROGRESS', expires_at: new Date(Date.now() + 60000), interim_answers: [],
      assessment_snapshot: { version: 'course-assessment-v2', required: ['SPEAKING', 'WRITING'], questions: [],
        weights: { SPEAKING: 1, WRITING: 1 }, passing_score: 70, minimum_scores: {} } };
    const sessions: any = { findOne: async () => session, findById: async () => session,
      updateOne: jest.fn().mockResolvedValue({ matchedCount: 1 }), findOneAndUpdate: async () => session };
    const submissions: any = { find: () => ({ lean: async () => [
      { skill: 'SPEAKING', final_score: 0 }, ...(bothReady ? [{ skill: 'WRITING', final_score: 0 }] : []),
    ] }) };
    const service = new CourseAssessmentService(sessions, submissions, {} as any, {} as any);
    const persist = jest.fn(async dto => ({ score: dto.assessment.score, is_passed: dto.assessment.is_passed }));
    const result = await service.finalize('learner', 'course', 'module', 'challenge', { session_id: session._id },
      () => ({ calculatedScore: 100, gradedQuestions: [] }), persist);
    expect(result.assessment_status).toBe(bothReady ? 'COMPLETED' : 'AWAITING_GRADING');
    if (bothReady) {
      expect(result.score).toBe(0);
      expect(result.is_passed).toBe(false);
    } else {
      expect(result.missing_skills).toEqual(['WRITING']);
      expect(persist).not.toHaveBeenCalled();
    }
  });
});
