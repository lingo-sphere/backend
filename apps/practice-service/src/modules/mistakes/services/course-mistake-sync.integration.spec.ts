import 'reflect-metadata';
import { Connection, createConnection } from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { UserMistakeSchema } from '../schemas/user-mistake.schema';
import { SpacedRepetitionScheduleSchema } from '../../srs/schemas/spaced-repetition-schedule.schema';
import { MistakeService } from './mistake.service';
import { UserWeaknessSchema } from '../../core/schemas/user-weakness.schema';
import { UserWeaknessService } from '../../core/services/user-weakness.service';

jest.setTimeout(120000);
describe('course mistake sync', () => {
  let mongo: MongoMemoryReplSet; let db: Connection; let service: any;
  beforeAll(async () => {
    mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    db = await createConnection(mongo.getUri()).asPromise();
    const mistakes = db.model('UserMistake', UserMistakeSchema);
    const schedules = db.model('SpacedRepetitionSchedule', SpacedRepetitionScheduleSchema);
    await Promise.all([mistakes.init(), schedules.init()]);
    service = Object.create(MistakeService.prototype);
    Object.assign(service, { mistakeModel: mistakes, srsModel: schedules });
  });
  afterAll(async () => { await db?.close(); await mongo?.stop(); });
  it('commits one receipt, one mistake and one schedule across repeated deliveries', async () => {
    const payload = { event_id: `course-test:${'a'.repeat(24)}`, user_id: 'learner', course_id: 'course1', test_type: 'challenge', mistakes: [{ question_id: 'course:course1:module1:challenge:q1', question_text: 'Which one?', options: [{ key: 'A', text: 'Yes' }, { key: 'B', text: 'No' }], user_answer: 'No', correct_answer: 'Yes', domain: 'READING', context_id: 'office' }] };
    await service.syncCourseMistakes(payload);
    await service.syncCourseMistakes(payload);
    expect(await db.collection('course_mistake_receipts').countDocuments()).toBe(1);
    expect(await db.collection('user_mistakes').countDocuments()).toBe(1);
    expect(await db.collection('spaced_repetition_schedule').countDocuments()).toBe(1);
    const mistake = await db.collection('user_mistakes').findOne({ user_id: 'learner' });
    expect(mistake).toMatchObject({ correct_answer: 'Yes', classification_snapshot: { domain: 'READING', context_id: 'office' } });
    expect(mistake.srs_schedule_id).toBeTruthy();
  });
  it('rolls back the receipt and earlier questions when one question is invalid', async () => {
    const payload = { event_id: `course-test:${'b'.repeat(24)}`, user_id: 'other', course_id: 'course2', test_type: 'challenge', mistakes: [{ question_id: 'course:course2:m:challenge:q1', question_text: 'Good', correct_answer: 'A', domain: 'READING' }, { question_id: 'invalid', question_text: 'Bad', correct_answer: 'B' }] };
    await expect(service.syncCourseMistakes(payload)).rejects.toThrow();
    expect(await db.collection('course_mistake_receipts').countDocuments({ _id: payload.event_id } as any)).toBe(0);
    expect(await db.collection('user_mistakes').countDocuments({ user_id: 'other' })).toBe(0);
  });
  it('grades course review on the server rather than trusting the client', async () => {
    const user = 'c'.repeat(24);
    const payload = { event_id: `course-test:${'d'.repeat(24)}`, user_id: user, course_id: 'course3', test_type: 'challenge', mistakes: [{ question_id: 'course:course3:m:challenge:q1', question_text: 'Choose', user_answer: 'No', correct_answer: 'Yes', domain: 'READING', options: [{ key: 'A', text: 'Yes' }, { key: 'B', text: 'No' }] }] };
    await service.syncCourseMistakes(payload);
    const mistake = await db.collection('user_mistakes').findOne({ user_id: user });
    service.outboxService = { createEvent: jest.fn() };
    const result = await service.reviewMistake(user, String(mistake._id), { is_correct: true, user_answer: 'No' });
    expect(result.is_correct).toBe(false);
    expect(result.consecutive_correct).toBe(0);
  });

  it('keeps concurrent transactional weakness updates without losing attempts', async () => {
    const model = db.model('ConcurrentWeakness', UserWeaknessSchema);
    await model.init();
    const weakness = new UserWeaknessService(model as any);
    await Promise.all(Array.from({ length: 4 }, async () => {
      const session = await db.startSession();
      try {
        await session.withTransaction(async () => {
          await weakness.track({ userId: 'transaction-learner', weaknessType: 'grammar',
            targetId: 'articles', isCorrect: false, domain: 'grammar' }, session);
        });
      } finally { await session.endSession(); }
    }));
    const row = await model.findOne({ user_id: 'transaction-learner' }).lean();
    expect(row.total_attempts).toBe(4);
    expect(row.total_mistakes).toBe(4);
  });
  it('updates profile once per review through both review endpoints', async () => {
    const user = 'e'.repeat(24);
    const row = await service.mistakeModel.create({ user_id: user, question_id: 'a'.repeat(24),
      question_text: 'Choose', user_answer: 'No', correct_answer: 'Yes', source_type: 'PRACTICE_SESSION',
      classification_snapshot: { domain: 'GRAMMAR', grammar_knowledge_id: 'articles' } });
    service.profileService = { updateProfileFromMistake: jest.fn(async () => undefined) };
    service.outboxService = { createEvent: jest.fn() };
    service.questionModel = {findById:() => ({lean:async () => null})};
    await service.submitMistakeReview(user, String(row._id), 'Yes');
    expect(service.profileService.updateProfileFromMistake).toHaveBeenCalledTimes(1);
    await service.reviewMistake(user, String(row._id), { is_correct: true, user_answer: 'Yes' });
    expect(service.profileService.updateProfileFromMistake).toHaveBeenCalledTimes(2);
    expect(service.profileService.updateProfileFromMistake).toHaveBeenLastCalledWith(user,
      expect.objectContaining({ is_correct: true }));
  });
});

