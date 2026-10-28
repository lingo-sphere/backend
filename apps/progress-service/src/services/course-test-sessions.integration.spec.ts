import 'reflect-metadata';
import { Connection, createConnection, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { CourseTestSessionSchema } from '../schemas/course-test-session.schema';
import { AssessmentProgressService } from './assessment-progress.service';
import { ProgressServiceController } from '../progress-service.controller';
import { ProgressServiceService } from '../progress-service.service';

jest.setTimeout(120000);
describe('Course test sessions management API', () => {
  let mongo: MongoMemoryServer, connection: Connection, model: any, app: INestApplication;
  const courseId = new Types.ObjectId().toString();
  const otherCourseId = new Types.ObjectId().toString();
  let sessionId: string;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    connection = await createConnection(mongo.getUri()).asPromise();
    model = connection.model('CourseTestSession', CourseTestSessionSchema);
    const service = new AssessmentProgressService(null, null, model, null, null, null, null, null);
    const module = await Test.createTestingModule({
      controllers: [ProgressServiceController],
      providers: [{ provide: ProgressServiceService, useValue: {
        getCourseTestSessions: service.getCourseTestSessions.bind(service),
        getCourseTestSession: service.getCourseTestSession.bind(service),
      } }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    const base = { user_id: 'learner', course_id: courseId, expires_at: new Date(),
      raw_questions: [{ question_text: 'Choose the answer', options: ['Yes', 'No'], correct_answer: 'A' }],
      interim_answers: [{ question_index: 0, selected_index: 0, selected_option: 'Yes' }],
      assessment_snapshot: { internal: true }, result: { score: 0 } };
    const rows = await model.create([
      { ...base, test_type: 'challenge', status: 'SUBMITTED', score: 0, is_passed: false, started_at: new Date('2026-10-01') },
      { ...base, test_type: 'final-test', status: 'EXPIRED', score: null, started_at: new Date('2026-10-02') },
      { ...base, course_id: otherCourseId, test_type: 'post-mini' },
      { ...base, isDeleted: true },
    ]);
    sessionId = String(rows[0]._id);
  });
  afterAll(async () => { await app?.close(); await connection?.close(); await mongo?.stop(); });

  it('lists actual test sessions without depending on Speaking/Writing submissions', async () => {
    const { body } = await request(app.getHttpServer()).get(`/progress/teacher/courses/${courseId}/test-sessions`).expect(200);
    expect(body).toHaveLength(2);
    expect(body.map((row: any) => row.test_type)).toEqual(['final-test', 'challenge']);
    expect(body[1].score).toBe(0);
    expect(body[0].score).toBeNull();
    expect(body[0]).not.toHaveProperty('raw_questions');
    expect(body[0]).not.toHaveProperty('result');
  });
  it('loads saved answers and question content when opening a test', async () => {
    const { body } = await request(app.getHttpServer()).get(`/progress/teacher/courses/${courseId}/test-sessions/${sessionId}`).expect(200);
    expect(body.raw_questions[0].question_text).toBe('Choose the answer');
    expect(body.interim_answers[0].selected_option).toBe('Yes');
    expect(body.score).toBe(0);
    expect(body).not.toHaveProperty('assessment_snapshot');
  });
  it('does not return a session under a different course or an invalid identifier', async () => {
    await request(app.getHttpServer()).get(`/progress/teacher/courses/${otherCourseId}/test-sessions/${sessionId}`).expect(404);
    await request(app.getHttpServer()).get(`/progress/teacher/courses/${courseId}/test-sessions/invalid`).expect(404);
  });
});
