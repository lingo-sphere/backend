import 'reflect-metadata';
import { Connection, createConnection, Model, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { CourseMeasurementProfileSchema } from '../schemas/course-measurement-profile.schema';
import { CourseTestSessionSchema } from '../schemas/course-test-session.schema';
import { UserCourseProgressSchema } from '../schemas/user-course-progress.schema';
import { CourseMeasurementService } from './course-measurement.service';
import { CourseProgressService } from './course-progress.service';
import { BaselineSource } from '../schemas/user-course-progress.schema';
import { measurementBlueprint } from './course-measurement.util';

jest.setTimeout(120000);
describe('Course baseline provenance and calibration lifecycle', () => {
  let db: Connection, mongo: MongoMemoryServer, profiles: Model<any>, sessions: Model<any>, progress: Model<any>;
  let measurements: CourseMeasurementService, course: CourseProgressService;
  const discovery = { callService: jest.fn() };
  const admin: any = { role: 'ADMIN', user_id: 'admin' };
  const courseId = new Types.ObjectId().toString(), userId = 'learner';
  const snapshot = () => ({ version: 'course-assessment-v2', required: ['LISTENING', 'READING'], questions: [{ skill_type: 'LISTENING' }, { skill_type: 'READING' }], duration_minutes: 60, comparison_group: 'test-group' });
  const fixture = () => ({ name: 'Synthetic test profile', version: '1', comparison_group: 'test-group', blueprint: measurementBlueprint(snapshot()),
    validation: { dataset: 'synthetic test fixture', sample_size: 10, notes: 'Tests only, not a validated production model.', reference_method: 'APP_MOCK_LR:fixture' },
    curves: { LISTENING: [{ input: 20, score: 100, lower: 80, upper: 120 }, { input: 80, score: 400, lower: 380, upper: 420 }] } });
  beforeAll(async () => {
    mongo = await MongoMemoryServer.create(); db = await createConnection(mongo.getUri()).asPromise();
    profiles = db.model('CourseMeasurementProfile', CourseMeasurementProfileSchema);
    sessions = db.model('CourseTestSession', CourseTestSessionSchema); progress = db.model('UserCourseProgress', UserCourseProgressSchema);
    measurements = new CourseMeasurementService(profiles, sessions);
    course = new CourseProgressService(progress as any, {} as any, {} as any, {} as any, {} as any, discovery as any, measurements);
    await Promise.all([profiles.init(), sessions.init(), progress.init()]);
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  beforeEach(async () => { await Promise.all([profiles.deleteMany({}), sessions.deleteMany({}), progress.deleteMany({})]); jest.clearAllMocks(); });
  const enroll = () => progress.create({ user_id: userId, course_id: courseId, total_lessons_count: 10, enrolled_at: new Date() });
  const mockResult = (extra: any = {}) => ({ attempt: { _id: new Types.ObjectId(), user_id: userId, status: 'SUBMITTED', attempt_type: 'FULL_TEST', total_questions: 200,
    submitted_at: new Date(Date.now() - 3600000), listening_scaled_score: 300, reading_scaled_score: 250, total_scaled_score: 550, scoring_version: 'fixture', ...extra },
    part_analysis: [{ part_number: 1, total_questions: 100 }, { part_number: 5, total_questions: 100 }] });
  it('publishes only as admin and freezes an immutable profile on the assessment snapshot', async () => {
    await expect(measurements.publish({ role: 'INSTRUCTOR' } as any, fixture())).rejects.toMatchObject({ status: 403 });
    const profile = await measurements.publish(admin, fixture());
    const frozen = await measurements.freeze({ ...snapshot(), measurement_profile_id: String(profile._id) });
    const persisted = await sessions.create({ user_id: userId, course_id: courseId, test_type: 'final-test', assessment_snapshot: frozen, started_at: new Date(), expires_at: new Date(Date.now() + 60000), duration_minutes: 60 });
    const restored: any = await sessions.findById(persisted._id).lean();
    expect(restored.assessment_snapshot.measurement_profile.blueprint).toEqual(measurementBlueprint(snapshot()));
    await profiles.updateOne({ _id: profile._id }, { $set: { version: 'changed in database' } });
    expect(frozen.measurement_profile.version).toBe('1');
    const mismatch = await measurements.freeze({ ...snapshot(), duration_minutes: 15, measurement_profile_id: String(profile._id) });
    expect(mismatch.measurement_profile).toBeUndefined(); expect(mismatch.measurement_warning).toBeDefined();
  });
  it('takes an exam baseline from the owned completed server result and ignores the client score', async () => {
    await enroll(); discovery.callService.mockResolvedValue(mockResult());
    const result = await course.establishBaseline(userId, courseId, { baseline_source: BaselineSource.PRE_TEST_2K, baseline_score: 990, attempt_id: new Types.ObjectId().toString() });
    expect(result.baseline.score).toBe(550); expect(result.baseline.scale).toBe('TOEIC_LR_990'); expect(result.baseline.verified).toBe(true);
    expect(discovery.callService.mock.calls[0][1]).toContain(`/result/${userId}`);
    await expect(course.establishBaseline(userId, courseId, { baseline_source: BaselineSource.SELF_DECLARED, baseline_score: 300 })).rejects.toMatchObject({ status: 400 });
  });
  it.each([{ user_id: 'other' }, { total_questions: 20 }, { status: 'IN_PROGRESS' }, { total_scaled_score: 700 }, { submitted_at: new Date(Date.now() - 100 * 86400000) }])('rejects an invalid baseline result: %j', async extra => {
    await enroll(); discovery.callService.mockResolvedValue(mockResult(extra));
    await expect(course.establishBaseline(userId, courseId, { baseline_source: BaselineSource.PRE_TEST_2K, attempt_id: new Types.ObjectId().toString() })).rejects.toMatchObject({ status: 400 });
    expect((await progress.findOne({ user_id: userId })).is_baseline_established).toBe(false);
  });
  it('labels self-report separately and prevents baseline selection after learning starts', async () => {
    const row = await enroll();
    await progress.updateOne({ _id: row._id }, { $set: { completed_lessons_count: 1 } });
    await expect(course.establishBaseline(userId, courseId, { baseline_source: BaselineSource.SELF_DECLARED, baseline_score: 650 })).rejects.toMatchObject({ status: 400 });
    await progress.updateOne({ _id: row._id }, { $set: { completed_lessons_count: 0 } });
    const result = await course.establishBaseline(userId, courseId, { baseline_source: BaselineSource.SELF_DECLARED, baseline_score: 650 });
    expect(result.baseline).toMatchObject({ kind: 'SELF_REPORTED', verified: false, scale: 'TOEIC_LR_990' });
    const report = await measurements.report(await progress.findById(row._id));
    expect(report.declared_baseline.score).toBe(650); expect(report.internal.delta).toBeNull();
  });
});
