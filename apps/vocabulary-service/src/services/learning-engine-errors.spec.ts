import { LearningEngineService } from './learning-engine.service';

describe('Learning engine transaction error handling', () => {
  async function failTransaction(error: unknown) {
    const transaction = {
      withTransaction: jest.fn().mockRejectedValue(error),
      endSession: jest.fn().mockResolvedValue(undefined),
    };
    const engine = Object.create(LearningEngineService.prototype);
    engine.sessionModel = {
      db: { startSession: jest.fn().mockResolvedValue(transaction) },
    };
    return { result: engine.atomic(jest.fn()), transaction };
  }

  it.each([null, 'connection lost', 17])(
    'preserves a non-Error rejection (%p) and closes the transaction',
    async (error) => {
      const { result, transaction } = await failTransaction(error);
      await expect(result).rejects.toBe(error);
      expect(transaction.endSession).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { code: 20 },
    new Error('Transaction numbers are only allowed on a replica set member'),
  ])('reports unsupported transactions as unavailable (%p)', async (error) => {
    const { result, transaction } = await failTransaction(error);
    await expect(result).rejects.toMatchObject({ status: 503 });
    expect(transaction.endSession).toHaveBeenCalledTimes(1);
  });
});
