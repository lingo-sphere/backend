import { ObjectId } from 'mongodb';
import { teacherReviewSummary, mergeTeacherReviews } from './teacher-review-summary.util';
import { ExamProfileService } from '@apps/exam-service/src/services/exam-profile.service';
import { CourseProgressService } from '@apps/progress-service/src/services/course-progress.service';
import { SpeakingPracticeService } from '@apps/practice-service/src/modules/core/services/speaking-practice.service';
import { WritingPracticeService } from '@apps/practice-service/src/modules/core/services/writing-practice.service';

const date = '2026-12-14T11:00:00.000Z';
function query(rows: any[]) {
  const chain: any = {};
  for (const name of ['select', 'sort', 'skip', 'limit', 'populate', 'lean']) chain[name] = jest.fn(() => chain);
  chain.exec = jest.fn(async () => rows);
  chain.then = (resolve, reject) => Promise.resolve(rows).then(resolve, reject);
  return chain;
}

describe('teacher review history summary', () => {
  it.each([
    { status: 'AI_GRADED', ai_score: 70, final_score: 70 },
    { practice_review: { status: 'REQUESTED' } }, { practice_review: { status: 'CLAIMED' } },
    { grading_status: 'IN_PROGRESS', teacher_score: 80 },
  ])('does not mark an AI grade, request, or claim as a completed review: %j', row => {
    expect(teacherReviewSummary(row, ['SPEAKING'])).toBeNull();
  });

  it.each([
    { is_score_manually_edited: true, score_edited_at: date },
    { is_teacher_reviewed: true, reviewed_at: date },
    { status: 'TEACHER_REVIEWED', reviewed_at: date },
    { practice_review: { status: 'RESOLVED', reviewed_at: date } },
    { score_source: 'TEACHER_INDEPENDENT', teacher_consensus_summary: { finalized_at: date } },
    { score_source: 'TEACHER_CONSENSUS', teacher_consensus_summary: { finalized_at: date } },
    { teacher_id: 'teacher-1', reviewed_at: date },
  ])('recognizes finalized reviews even when the score remains zero: %j', row => {
    expect(teacherReviewSummary({ ...row, overall_score: 0, original_ai_score: 0 }, ['SPEAKING']))
      .toEqual({ reviewed_at: date, skills: ['SPEAKING'] });
  });

  it('combines only reviewed skills and keeps the latest review time', () => {
    expect(mergeTeacherReviews([null, { reviewed_at: '2026-12-13T00:00:00.000Z', skills: ['SPEAKING'] },
      { reviewed_at: date, skills: ['WRITING', 'SPEAKING'] }]))
      .toEqual({ reviewed_at: date, skills: ['SPEAKING', 'WRITING'] });
  });

  it('includes an exam teacher review in the serialized history rather than dropping it', async () => {
    const rows: any[] = [false, true].map(reviewed => ({ _id: new ObjectId(), user_id: 'student-1', exam_id: 'exam-1',
      is_score_manually_edited: reviewed, score_edited_at: reviewed ? date : undefined,
      total_questions: 1, speaking_scaled_score: 0, writing_scaled_score: 0,
      toObject() { return { ...this }; } }));
    const service = new ExamProfileService({} as any, {} as any, { find: () => query(rows) } as any);
    const history = await service.getUserExamHistory('student-1');
    expect(history[0].teacher_review).toBeNull();
    // An overall edit does not prove that the teacher reviewed every individual skill.
    expect(history[1].teacher_review).toEqual({ reviewed_at: date, skills: [] });
  });

  it('joins course skill reviews to the right user, course, and session in a batch', async () => {
    const ids = [new ObjectId().toHexString(), new ObjectId().toHexString()];
    const sessions = ids.map(_id => ({ _id, course_id: 'course-1', test_type: 'final-test' }));
    const skills = [
      { session_id: ids[0], course_id: 'course-1', skill: 'SPEAKING', status: 'TEACHER_REVIEWED' },
      { session_id: ids[0], course_id: 'course-1', skill: 'WRITING', status: 'AI_GRADED' },
      { session_id: ids[1], course_id: 'other-course', skill: 'WRITING', status: 'TEACHER_REVIEWED' },
    ];
    const skillModel: any = { find: jest.fn(() => query(skills)) };
    const sessionModel: any = { find: jest.fn(() => query(sessions)) };
    const attempts = ids.map(attempt_id => ({ attempt_id, score: 0, is_passed: false, submitted_at: date }));
    const service = new CourseProgressService({ find: () => query([{ course_id: 'course-1', final_test_attempts: attempts }]) } as any,
      { find: () => query([]) } as any, {} as any, skillModel, sessionModel, {} as any, {} as any, {} as any);
    const history = await service.getAllUserTestAttempts('student-1');
    expect(history[0]).toMatchObject({ score: 0, teacher_review: { reviewed_at: null, skills: ['SPEAKING'] } });
    expect(history[1].teacher_review).toBeNull();
    expect(skillModel.find).toHaveBeenCalledTimes(1);
    expect(skillModel.find).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'student-1', session_id: { $in: ids }, isDeleted: { $ne: true } }));
  });

  it('keeps course objective reviews distinct from skills still waiting for a teacher', async () => {
    const id = new ObjectId().toHexString();
    const row = { attempt_id: id, course_id: 'course-1' };
    const service: any = Object.create(CourseProgressService.prototype);
    Object.assign(service, { sessionModel: { find: () => query([{ _id: id, course_id: 'course-1',
      score_source: 'TEACHER_INDEPENDENT', objective_consensus_by_skill: { LISTENING: 70, READING: 80 },
      result: { skill_scores: { LISTENING: 70, READING: 80, SPEAKING: 90, WRITING: 90 } } }]) },
      skillSubmissionModel: { find: () => query([]) } });
    expect((await service.withTeacherReviews('student-1', [row]))[0].teacher_review.skills).toEqual(['LISTENING', 'READING']);
  });

  it('returns speaking review markers for both plain and paginated history', async () => {
    const rows = [false, true].map(reviewed => ({ _id: new ObjectId(), task_snapshot: { title: 'Task' }, overall_score: 0,
      ...(reviewed ? { practice_review: { status: 'RESOLVED', reviewed_at: date } } : {}) }));
    const service: any = Object.create(SpeakingPracticeService.prototype);
    service.speakingAttemptModel = { find: () => query(rows), countDocuments: () => ({ exec: async () => rows.length }) };
    expect((await service.getUserSpeakingAttempts('student-1'))[0].teacher_review).toBeNull();
    expect((await service.getUserSpeakingAttempts('student-1', 10, 1, 'recent')).items[1].teacher_review)
      .toEqual({ reviewed_at: date, skills: ['SPEAKING'] });
  });

  it('returns writing review markers without exposing drafts as completed teacher reviews', async () => {
    const rows: any[] = ['CLAIMED', 'RESOLVED'].map(status => ({ _id: new ObjectId(), overall_score: 0,
      practice_review: { status, reviewed_at: date }, toObject() { return { ...this }; } }));
    const service: any = Object.create(WritingPracticeService.prototype);
    service.submissionModel = { find: () => query(rows), countDocuments: () => ({ exec: async () => rows.length }),
      collection: { aggregate: () => ({ toArray: async () => [] }) } };
    const history = await service.getMySubmissions('student-1');
    expect(history.items[0].teacher_review).toBeNull();
    expect(history.items[1].teacher_review).toEqual({ reviewed_at: date, skills: ['WRITING'] });
  });
});
