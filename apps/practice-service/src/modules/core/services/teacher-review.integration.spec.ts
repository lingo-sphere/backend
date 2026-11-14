import 'reflect-metadata';
import { createConnection, Connection, Types } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { PracticeSubmissionReviewService } from './practice-submission-review.service';
import { WritingSubmissionSchema } from '../schemas/writing-submission.schema';
import { SpeakingAttemptSchema } from '../schemas/speaking-attempt.schema';
import { WritingGradingRequestSchema } from '../schemas/writing-grading-request.schema';
import { SpeakingGradingRequestSchema } from '../schemas/speaking-grading-request.schema';
import { WritingExerciseSchema } from '../schemas/writing-exercise.schema';
import { SpeakingExerciseSchema } from '../schemas/speaking-exercise.schema';
import { teacherRubric, gradeByTeacher } from '@libs/common/src/utils/teacher-grading.util';
import { UserSkillSubmissionSchema } from '@apps/progress-service/src/schemas/user-skill-submission.schema';
import { SkillSubmissionService } from '@apps/progress-service/src/services/skill-submission.service';

jest.setTimeout(120000);
describe('Teacher rubric and manual recovery in isolated MongoDB', () => {
  let mongo: MongoMemoryReplSet, db: Connection, writing: any, speaking: any, writingRequests: any, speakingRequests: any, course: any;
  let reviews: PracticeSubmissionReviewService;
  const admin = { role: 'ADMIN', user_id: 'teacher', email: 'teacher@example.test' } as any;
  const exercise = new Types.ObjectId().toString();
  const task = (type = 'WRITE_EMAIL', standard = 'PRACTICAL') => ({ exercise_type: type, grading_standard: standard, task_prompt: 'Confirm the meeting and ask for an agenda.', title: 'Frozen original task' });
  const grade = (skill: string, frozen: any, score = 80, raw?: number) => ({ criteria_scores: Object.fromEntries(teacherRubric(skill, frozen).criteria.map(c => [c.key, c.applicable ? score : null])), raw_score: raw });
  const dto = (skill: string, frozen: any, score = 80, raw?: number) => ({ expected_revision: 0, decision: 'ADJUST' as const, score: 99, teacher_grading: grade(skill, frozen, score, raw), feedback: 'Giáo viên đối chiếu bài làm và đề gốc, giải thích mức điểm.' });
  const outbox = { createEvent: jest.fn() };
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    writing = db.model('WritingSubmission', WritingSubmissionSchema); speaking = db.model('SpeakingAttempt', SpeakingAttemptSchema);
    writingRequests = db.model('WritingGradingRequest', WritingGradingRequestSchema); speakingRequests = db.model('SpeakingGradingRequest', SpeakingGradingRequestSchema);
    course = db.model('UserSkillSubmission', UserSkillSubmissionSchema);
    const exw = db.model('WritingExercise', WritingExerciseSchema), exs = db.model('SpeakingExercise', SpeakingExerciseSchema);
    reviews = new PracticeSubmissionReviewService(speaking, writing, exs, exw, speakingRequests, writingRequests,
      {} as any, {} as any, {} as any, outbox as any, {} as any, {} as any);
    // Projection code is independently covered; focus on saved evidence, scores and atomic state.
    jest.spyOn(reviews as any, 'refreshScores').mockResolvedValue(undefined);
    await Promise.all([writing.init(), speaking.init(), writingRequests.init(), speakingRequests.init(), course.init()]);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { for (const model of [writing, speaking, writingRequests, speakingRequests, course]) await model.deleteMany({}); outbox.createEvent.mockReset().mockResolvedValue({}); });
  async function failedWriting(frozen = task(), status = 'FAILED') {
    return writingRequests.create({ user_id: 'learner', exercise_id: exercise, request_id: new Types.ObjectId().toString(), status,
      input: { user_content: 'I can attend. Please send an agenda.' }, context: { task: frozen, exercise: frozen } });
  }
  it('v4 rejects total-only adjustment, gates teacher scores and KEEP preserves the resolved assessment', async () => {
    const frozen = { ...task(), grading_version: 'writing-v4' };
    const row = await writing.create({ user_id: 'learner', exercise_id: exercise, content: 'I study English every day.', overall_score: 66, ai_evaluation: { overall_score: 66 }, task_snapshot: frozen });
    await expect(reviews.decide('WRITING', String(row._id), admin, { expected_revision: 0, decision: 'ADJUST', score: 95, feedback: 'Chỉ gửi tổng điểm để kiểm tra chặn bỏ qua luật.' })).rejects.toThrow('phiếu chấm');
    const input: any = dto('WRITING', frozen, 90);
    input.teacher_grading.criteria_scores.task_achievement = 0;
    input.teacher_grading.task_assessment = { outcome: 'OFF_TOPIC', reason: 'Bài nói về học tiếng Anh thay vì trả lời email cuộc họp.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] };
    expect((await reviews.decide('WRITING', String(row._id), admin, input)).overall_score).toBe(0);
    const saved = await writing.findById(row._id).lean();
    expect(saved.original_ai_score).toBe(66);
    expect(saved.practice_review.teacher_grading.score_policy.final_score).toBe(0);
    await reviews.decide('WRITING', String(row._id), admin, { expected_revision: 1, decision: 'KEEP', feedback: 'Giữ nguyên kết quả giáo viên đã xác nhận trước đó.' });
    const kept = await writing.findById(row._id).lean();
    expect(kept.overall_score).toBe(0);
    expect(kept.practice_review.teacher_grading.task_assessment.outcome).toBe('OFF_TOPIC');
    expect(kept.review_history).toHaveLength(2);
  });
  it('v4 course review blocks total-only, supports KEEP_AI and retains task policy metadata', async () => {
    const frozen = { ...task(), grading_version: 'writing-v4' };
    const scores = grade('WRITING', frozen, 90).criteria_scores;
    scores.task_achievement = 0;
    const assessment = { outcome: 'OFF_TOPIC', reason: 'Bài nói về học tiếng Anh thay vì trả lời email cuộc họp.', requirements: [{ requirement_id: 'R0', status: 'MISSING', evidence: [] }] };
    const row = await course.create({ user_id: 'learner', course_id: exercise, skill: 'WRITING', status: 'AI_GRADED', essay_text: 'I study English every day.', task_snapshot: frozen, ai_score: 0, final_score: 0,
      ai_evaluation: { overall_score: 0, raw_score: 0, criteria_scores: scores, task_assessment: assessment } });
    const assessmentService = { refreshReviewedResult: jest.fn() };
    const service = new SkillSubmissionService(course, {} as any, {} as any, outbox as any, {} as any, assessmentService as any, {} as any);
    await expect(service.teacherReviewSubmission(String(row._id), 'teacher', 'Teacher', { teacher_score: 95 })).rejects.toThrow('phiếu chấm');
    await service.teacherReviewSubmission(String(row._id), 'teacher', 'Teacher', { teacher_score: 95, decision: 'KEEP_AI' });
    const saved = await course.findById(row._id).lean();
    expect(saved.final_score).toBe(0);
    expect(saved.ai_score).toBe(0);
    expect(saved.teacher_grading.task_assessment.outcome).toBe('OFF_TOPIC');
    expect(saved.teacher_grading.score_policy.final_score).toBe(0);
  });
  it('calculates Writing scores on the server, preserves original AI and diagnostic evidence, and rejects a stale revision', async () => {
    const frozen = task();
    const row = await writing.create({ user_id: 'learner', exercise_id: exercise, content: 'I can attend.', overall_score: 80, original_ai_score: 80, ai_evaluation: { overall_score: 80, criteria_scores: { task_achievement: 80 } }, task_snapshot: frozen });
    const result = await reviews.decide('WRITING', String(row._id), admin, dto('WRITING', frozen, 0));
    expect(result.overall_score).toBe(0); expect(result.ai_score).toBe(80);
    const saved = await writing.findById(row._id).lean();
    expect(saved.ai_evaluation.criteria_scores.task_achievement).toBe(80);
    expect(saved.practice_review.teacher_grading.criteria_scores.task_achievement).toBe(0);
    expect(saved.review_history[0]).toMatchObject({ previous_score: 80, score: 0, max_score: 100, grading_standard: 'PRACTICAL' });
    await expect(reviews.decide('WRITING', String(row._id), admin, dto('WRITING', frozen))).rejects.toThrow('cập nhật');
  });
  it('TOEIC uses a holistic task band independently of diagnostic percentages', () => {
    const frozen = task('WRITE_EMAIL', 'TOEIC');
    const result = gradeByTeacher('WRITING', frozen, grade('WRITING', frozen, 90, 0));
    expect(result.raw_score).toBe(0); expect(result.overall_score).toBe(0);
    expect(result.criteria_scores.task_achievement).toBe(90);
    expect(() => gradeByTeacher('WRITING', frozen, grade('WRITING', frozen, 90, 1.5))).toThrow();
  });
  it('rejects a stored result whose score scale does not match its frozen rubric', async () => {
    const frozen = task('WRITE_EMAIL', 'TOEIC');
    const row = await writing.create({ user_id: 'learner', exercise_id: exercise, content: 'I can attend.', task_snapshot: frozen, overall_score: 80, grading_standard: 'TOEIC', max_score: 100 });
    await expect(reviews.decide('WRITING', String(row._id), admin, dto('WRITING', frozen, 80, 3))).rejects.toThrow('thang điểm');
    expect((await writing.findById(row._id)).review_revision).toBe(0);
  });
  it('recovers failed Writing from frozen input without inventing an AI grade or XP/SRS event', async () => {
    const request = await failedWriting();
    const detail = await reviews.detail('WRITING', String(request._id), admin);
    expect(detail.content).toContain('agenda'); expect(detail.teacher_rubric).not.toBeNull();
    const result = await reviews.decide('WRITING', String(request._id), admin, dto('WRITING', task(), 75));
    expect(result).toMatchObject({ overall_score: 75, ai_score: null, grading_origin: 'TEACHER', revision: 1 });
    const saved = await writing.findById(result.id).lean();
    expect(saved.content).toBe('I can attend. Please send an agenda.');
    expect(saved.ai_evaluation || {}).toEqual({}); expect(saved.original_ai_score).toBeNull();
    expect((await writingRequests.findById(request._id)).submission_id).toBe(result.id);
    expect(outbox.createEvent).toHaveBeenCalledWith('notification_queue', 'PRACTICE_REVIEW_RESOLVED', expect.any(Object), expect.anything());
    expect(outbox.createEvent).toHaveBeenCalledTimes(1);
    expect((await reviews.ownerResult('WRITING', result.id, 'learner')).ai_score).toBeNull();
    await expect(reviews.ownerResult('WRITING', result.id, 'other')).rejects.toThrow();
    await expect(reviews.decide('WRITING', String(request._id), admin, dto('WRITING', task()))).rejects.toThrow();
    expect(await writing.countDocuments()).toBe(1);
  });
  it('manual grading rolls back result and request status if the notification event cannot be saved', async () => {
    const request = await failedWriting();
    outbox.createEvent.mockRejectedValue(new Error('event write failed'));
    await expect(reviews.decide('WRITING', String(request._id), admin, dto('WRITING', task()))).rejects.toThrow('event write failed');
    expect(await writing.countDocuments()).toBe(0);
    expect((await writingRequests.findById(request._id)).status).toBe('FAILED');
  });
  it('rejects incomplete criteria, missing frozen prompt and a processing request', async () => {
    const request = await failedWriting();
    await expect(reviews.decide('WRITING', String(request._id), admin, { ...dto('WRITING', task()), teacher_grading: { criteria_scores: {} } })).rejects.toThrow();
    const invalid = await failedWriting({ ...task(), task_prompt: '' });
    await expect(reviews.decide('WRITING', String(invalid._id), admin, dto('WRITING', task()))).rejects.toThrow('đề gốc');
    const processing = await failedWriting(task(), 'PROCESSING');
    await expect(reviews.decide('WRITING', String(processing._id), admin, dto('WRITING', task()))).rejects.toThrow('đang xử lý');
  });
  it('manual failed-request access stays admin-only and concurrent submissions create one result', async () => {
    const request = await failedWriting();
    await expect(reviews.detail('WRITING', String(request._id), { ...admin, role: 'INSTRUCTOR' })).rejects.toThrow();
    const attempts = await Promise.allSettled([reviews.decide('WRITING', String(request._id), admin, dto('WRITING', task())), reviews.decide('WRITING', String(request._id), admin, dto('WRITING', task()))]);
    expect(attempts.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    expect(await writing.countDocuments()).toBe(1);
  });
  it('Speaking requires original audio, supports valid zero, and leaves AI score absent', async () => {
    const frozen = task('OPINION_RESPONSE');
    const request = await speakingRequests.create({ user_id: 'learner', exercise_id: exercise, request_id: 'speaking-one', status: 'FAILED', input: { transcription: 'Transcript alone' }, exercise_snapshot: frozen });
    await expect(reviews.decide('SPEAKING', String(request._id), admin, dto('SPEAKING', frozen, 0))).rejects.toThrow('audio');
    await speakingRequests.updateOne({ _id: request._id }, { $set: { 'input.audio_data': 'data:audio/webm;base64,' + Buffer.alloc(200).toString('base64') } });
    const result = await reviews.decide('SPEAKING', String(request._id), admin, dto('SPEAKING', frozen, 0));
    expect(result).toMatchObject({ overall_score: 0, ai_score: null });
    expect((await speaking.findById(result.id)).pronunciation_score).toBeNull();
  });
  it('course grading accepts a failed submission with a complete rubric, preserves absent AI score and recalculates total', async () => {
    const frozen = task();
    const row = await course.create({ user_id: 'learner', course_id: exercise, skill: 'WRITING', status: 'GRADING_FAILED', essay_text: 'I can attend.', task_snapshot: frozen });
    const assessment = { refreshReviewedResult: jest.fn() };
    const service = new SkillSubmissionService(course, {} as any, {} as any, outbox as any, {} as any, assessment as any, {} as any);
    await service.teacherReviewSubmission(String(row._id), 'teacher', 'Teacher', { teacher_score: 99, teacher_feedback: 'Đã đối chiếu các tiêu chí với bài viết gốc.', teacher_grading: grade('WRITING', frozen, 60) });
    const saved = await course.findById(row._id);
    expect(saved.ai_score).toBeNull(); expect(saved.teacher_score).toBe(60); expect(saved.final_score).toBe(60);
    expect(saved.status).toBe('TEACHER_REVIEWED'); expect(assessment.refreshReviewedResult).toHaveBeenCalled();
  });
});
