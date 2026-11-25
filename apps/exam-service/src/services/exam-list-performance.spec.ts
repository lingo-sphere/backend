import { createConnection, Schema, Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { ExamService } from './exam.service';

describe('exam list statistics scope', () => {
  it('limits aggregation to returned exam IDs in both BSON and legacy string form', async () => {
    const id = new Types.ObjectId();
    const exams = [{ _id: id, title: 'Exam', total_attempts: 2, avg_score: 20 }];
    const aggregate = jest.fn(async (_pipeline: any[]) => [{ _id: id, total_attempts: 3, avg_score: 42.4 }]);
    const model = { find: jest.fn(() => ({ sort: () => ({ lean: () => ({ exec: async () => exams }) }) })) };
    const service = new ExamService(model as any, {} as any, {} as any, { aggregate } as any, {} as any, {} as any);
    const result = await service.getAllExams();
    expect(result).toEqual([{ ...exams[0], total_attempts: 3, avg_score: 42 }]);
    expect(aggregate.mock.calls[0][0][0].$match.exam_id.$in).toEqual([id, String(id)]);
  });
  it('does not scan attempts when no exam matches', async () => {
    const aggregate = jest.fn();
    const model = { find: () => ({ sort: () => ({ lean: () => ({ exec: async () => [] }) }) }) };
    const service = new ExamService(model as any, {} as any, {} as any, { aggregate } as any, {} as any, {} as any);
    await expect(service.getAllExams()).resolves.toEqual([]);
    expect(aggregate).not.toHaveBeenCalled();
  });
});

describe('exam list against MongoDB', () => {
  it('retains BSON and legacy string exam statistics while excluding unrelated exams', async () => {
    const server = await MongoMemoryServer.create();
    const db = await createConnection(server.getUri()).asPromise();
    try {
      const exams = db.model('PerfExam', new Schema({}, { strict: false, collection: 'exams' }));
      const attempts = db.model('PerfAttempt', new Schema({}, { strict: false, collection: 'attempts' }));
      const first = new Types.ObjectId(), second = new Types.ObjectId(), other = new Types.ObjectId();
      await exams.collection.insertMany([{ _id: first, category: 'keep', code: 'A' }, { _id: second, category: 'keep', code: 'B' }, { _id: other, category: 'other', code: 'C' }]);
      await attempts.collection.insertMany([
        { exam_id: first, status: 'SUBMITTED', total_scaled_score: 50 },
        { exam_id: String(second), status: 'SUBMITTED', total_scaled_score: 70 },
        { exam_id: other, status: 'SUBMITTED', total_scaled_score: 90 },
      ]);
      const service = new ExamService(exams as any, {} as any, {} as any, attempts as any, {} as any, {} as any);
      const result = await service.getAllExams('keep');
      expect(result.map(row => [row.code, row.total_attempts, row.avg_score])).toEqual([['A', 1, 50], ['B', 1, 70]]);
    } finally {
      await db.close();
      await server.stop();
    }
  }, 120000);
});
