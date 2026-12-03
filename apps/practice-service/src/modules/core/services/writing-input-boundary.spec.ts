import { WritingPracticeService } from './writing-practice.service';

describe('Practice Writing input rejection', () => {
  it('does not queue invalid content for a later paid grading attempt', async () => {
    const exercise = { _id: '111111111111111111111111', exercise_type: 'EXPRESS_OPINION', title: 'Remote work',
      prompt_text: 'Explain whether you prefer remote work.', rubric: {}, cefr_level: 'B1', min_words: 200, max_words: 300 };
    const requests = { findOne: jest.fn(async () => null), create: jest.fn() };
    const submissions = { findOne: jest.fn(async () => null), create: jest.fn() };
    const discovery = { callService: jest.fn() };
    const service = new WritingPracticeService({ findOne: () => ({ lean: async () => exercise }) } as any,
      submissions as any, {} as any, discovery as any, {} as any, {} as any,
      { learningTargets: async () => [] } as any, requests as any, {} as any);
    await expect(service.submitWritingSubmission('learner', { exercise_id: String(exercise._id), request_id: 'request',
      user_content: 'Tôi thích làm việc tại nhà vì tôi có thể tiết kiệm thời gian.', async_grading: true } as any)).rejects.toThrow('Chưa gọi AI');
    expect(requests.create).not.toHaveBeenCalled();
    expect(submissions.create).not.toHaveBeenCalled();
    expect(discovery.callService).not.toHaveBeenCalled();
  });
});
