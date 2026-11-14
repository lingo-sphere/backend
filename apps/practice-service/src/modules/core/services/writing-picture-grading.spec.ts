import { WritingPracticeService } from './writing-practice.service';
import { writingProfile, WRITING_CRITERIA } from '@libs/common/src/utils/writing-grading.util';

describe('Picture writing submission', () => {
  function fixture(imageDescription: string) {
    const content = 'A worker is scanning a box.';
    const exercise = {
      _id: '111111111111111111111111', title: 'Warehouse', status: 'PUBLISHED',
      exercise_type: 'DESCRIBE_PICTURE', prompt_text: 'Describe the picture.',
      image_description: imageDescription, cefr_level: 'B1', revision: 1,
    };
    const profile = writingProfile(exercise);
    const output = {
      task_assessment: { outcome: 'ON_TASK', reason: 'Bài mô tả đúng hành động chính trong ảnh.', requirements: [{ requirement_id: 'R0', status: 'MET', evidence: [content] }] },
      score_reason: 'The response describes the visible action.',
      criteria_scores: Object.fromEntries(WRITING_CRITERIA.map(key => [key, profile.applicable.includes(key) ? 80 : null])),
      criteria_feedback: Object.fromEntries(WRITING_CRITERIA.map(key => [key, { comment: 'Checked against the task.', evidence: [] }])),
      strengths: [], weaknesses: [], actionable_tips: [], grammar_errors: [],
      learning_observations: [], improved_version: content,
    };
    const ai = { callService: jest.fn().mockResolvedValue({ _id: 'evaluation', status: 'COMPLETED', model_id: 'fixture', output_data: output }) };
    let gradingRequest: any;
    let submission: any;
    const submissions = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn(async value => { submission = { _id: '222222222222222222222222', ...value }; return submission; }),
      findById: jest.fn(async () => submission),
    };
    const requests = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn(async value => { gradingRequest = value; return value; }),
      findOneAndUpdate: jest.fn(async () => gradingRequest),
      exists: jest.fn().mockResolvedValue(true), updateOne: jest.fn().mockResolvedValue({}),
    };
    const outbox = { createEvent: jest.fn().mockResolvedValue({}) };
    const service = new WritingPracticeService(
      { findOne: () => ({ lean: async () => exercise }) } as any,
      submissions as any, outbox as any, ai as any,
      { updateWritingStats: jest.fn().mockResolvedValue({}) } as any, {} as any,
      { learningTargets: jest.fn().mockResolvedValue([]), recordSafely: jest.fn().mockResolvedValue({}) } as any,
      requests as any,
    );
    return { service, ai, submissions, requests, content, exercise, outbox };
  }

  it('passes verified image facts to AI and returns the saved grade', async () => {
    const facts = 'A worker holds a scanner over a cardboard box in a warehouse.';
    const f = fixture(facts);
    const result = await f.service.submitWritingSubmission('learner', {
      exercise_id: f.exercise._id, user_content: f.content, request_id: 'picture-test',
    } as any);
    expect(f.ai.callService).toHaveBeenCalledWith('ai-service', expect.any(String), expect.objectContaining({
      body: expect.objectContaining({ input_data: expect.objectContaining({ image_description: facts, student_submission: f.content }) }),
    }));
    expect(result).toMatchObject({ status: 'COMPLETED', overall_score: 80, task_snapshot: { image_description: facts } });
    expect(f.outbox.createEvent).toHaveBeenCalledTimes(1);
  });

  it('rejects missing picture facts before charging AI or recording a score', async () => {
    const f = fixture('');
    await expect(f.service.submitWritingSubmission('learner', {
      exercise_id: f.exercise._id, user_content: f.content, request_id: 'missing-picture-test',
    } as any)).rejects.toThrow('Bài mô tả ảnh chưa có dữ kiện ảnh đã kiểm tra');
    expect(f.ai.callService).not.toHaveBeenCalled();
    expect(f.requests.create).not.toHaveBeenCalled();
    expect(f.submissions.create).not.toHaveBeenCalled();
  });
});
