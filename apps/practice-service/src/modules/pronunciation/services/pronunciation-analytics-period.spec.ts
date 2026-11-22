import { PronunciationPracticeService } from './pronunciation-practice.service';

describe('pronunciation analytics period', () => {
  it('filters completed attempts and counts confusion evidence once', async () => {
    const attempt = { _id: 'a', overall_score: 0, is_minimal_pair_correct: false, is_transcription_correct: false, actual_phoneme: 's', classification_snapshot: { target_phonemes: ['z'] }, completed_at: new Date(), exercise_id: {} };
    const query: any = { sort: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(), populate: jest.fn().mockReturnThis(), lean: jest.fn().mockReturnThis(), exec: jest.fn().mockResolvedValue([attempt]) };
    const model: any = { find: jest.fn().mockReturnValue(query) };
    const service = new PronunciationPracticeService({} as any, model, {} as any, {} as any, {} as any);
    const result = await service.getPhonemeAnalytics('learner', '7d');
    expect(model.find).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'learner', status: 'COMPLETED', isDeleted: { $ne: true }, completed_at: expect.objectContaining({ $gte: expect.any(Date), $lte: expect.any(Date) }) }));
    expect(result.behavior_stats.total_attempts).toBe(1);
    expect(result.chronic_phonemes[0]).toMatchObject({ expected: 'z', actual: 's', frequency: 1 });
  });
});
