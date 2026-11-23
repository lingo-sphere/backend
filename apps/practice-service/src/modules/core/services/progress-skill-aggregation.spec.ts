import { countReadingExercises } from './user-practice-profile.service';
import { PracticeAnalyticsService } from './practice-analytics.service';

describe('progress skill aggregation', () => {
  it('does not count listening exercises as reading on a day without reading', () => {
    expect(countReadingExercises([{ skill: 'listening', exercises_count: 6 }])).toBe(0);
    expect(countReadingExercises([{ skill: 'reading', exercises_count: 2 }, { skill: 'listening', exercises_count: 6 }])).toBe(2);
    expect(countReadingExercises([{ skill: 'reading', exercises_count: 0, exercises_completed: 4 }])).toBe(0);
  });
  it('uses actual completed attempts to calculate a chronological trend', async () => {
    const model: any = { find: jest.fn().mockReturnValue({ sort: () => ({ lean: async () => [
      { _id: '2', status: 'COMPLETED', created_at: new Date('2026-11-02'), answers: [{ exercise_type: 'detail', is_correct: true }] },
      { _id: '1', status: 'COMPLETED', created_at: new Date('2026-11-01'), answers: [{ exercise_type: 'detail', is_correct: false }] },
    ] }) }) };
    const service = new PracticeAnalyticsService(model, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const stats = await service.getSkillStats('learner', 'reading', 'all');
    expect(stats).toMatchObject({ total_attempts: 2, total_questions: 2, accuracy: 50, trend: 'IMPROVING' });
    expect(model.find).toHaveBeenCalledWith(expect.objectContaining({ status: 'COMPLETED', isDeleted: { $ne: true } }));
  });
  it('distinguishes an ungraded writing submission from a graded zero', async () => {
    const model: any = { find: jest.fn().mockReturnValue({ sort: () => ({ lean: async () => [
      { _id: '1', status: 'COMPLETED', created_at: new Date('2026-01-01'), overall_score: 0 },
      { _id: '2', status: 'COMPLETED', created_at: new Date('2026-01-02'), overall_score: 0, ai_evaluation: { overall_score: 0 } },
      { _id: '3', status: 'COMPLETED', created_at: new Date('2026-01-03'), overall_score: 80, ai_evaluation: { overall_score: 80 } },
    ] }) }) };
    const service = new PracticeAnalyticsService({} as any, {} as any, {} as any, {} as any, model, {} as any, {} as any, {} as any, {} as any, {} as any);
    const stats = await service.getSkillStats('learner', 'writing', 'all');
    expect(stats).toMatchObject({ total_attempts: 3, graded_attempts: 2, accuracy: 40 });
  });
  it('reuses the same attempts to calculate histories for multiple dimensions', async () => {
    const attempts = Array.from({ length: 10 }, (_, index) => ({
      status: 'COMPLETED',
      created_at: new Date(index < 5 ? '2026-11-01' : '2026-11-02'),
      answers: [
        { exercise_type: 'detail', is_correct: index >= 5 },
        { exercise_type: 'inference', is_correct: index < 5 },
      ],
    }));
    const model: any = { find: jest.fn().mockReturnValue({ sort: () => ({ lean: async () => attempts }) }) };
    const service = new PracticeAnalyticsService(model, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any);
    const result = await service.analyzeWeaknesses('learner', 'reading', 'all');
    expect(model.find).toHaveBeenCalledTimes(1);
    expect(result).toHaveLength(2);
    expect(result.find((item) => item.dimension_id === 'detail')).toMatchObject({ questions: 10, accuracy: 50, trend: 'IMPROVING' });
    expect(result.find((item) => item.dimension_id === 'inference')).toMatchObject({ questions: 10, accuracy: 50, trend: 'DECLINING' });
  });

});
