import { CourseAssessmentService } from './course-assessment.service';

describe('course assessment mistake snapshot', () => {
  it('stores pending delivery with the saved result and the correct answer text', async () => {
    const id = 'a'.repeat(24);
    const snapshot = { required: ['LISTENING', 'READING'], passing_score: 60, questions: [{ id: 'q1', question_text: 'Question', options: ['Yes', 'No'], correct_answer: 'A', skill_type: 'LISTENING', context_id: 'office' }], quiz_audio: 'audio/example.mp3' };
    const row: any = { _id: id, module_id: 'mod', test_type: 'challenge', expires_at: new Date(Date.now() + 60000), assessment_snapshot: snapshot };
    const sessions: any = { updateOne: jest.fn().mockResolvedValue({}), findById: jest.fn().mockResolvedValue({ interim_answers: [{ question_index: 0, selected_index: 1 }] }), findOneAndUpdate: jest.fn().mockResolvedValue(row) };
    const submissions: any = { find: () => ({ lean: async () => [] }) };
    const service = new CourseAssessmentService(sessions, submissions, {} as any, {} as any);
    jest.spyOn(service, 'getSession').mockResolvedValue(row);
    const grade = () => ({ calculatedScore: 0, gradedQuestions: [{ is_correct: false, correct_index: 0, selected_option: 'No', correct_answer: 'A', skill_type: 'LISTENING' }] });
    await service.finalize('learner', 'course1', 'mod', 'challenge', { session_id: id }, grade, async () => ({ score: 0 }));
    const saved = sessions.updateOne.mock.calls.find((call: any[]) => call[1].$set?.result);
    expect(saved[1].$set.mistake_sync).toMatchObject({ status: 'PENDING', event_id: `course-test:${id}`, user_id: 'learner', mistakes: [{ question_id: 'course:course1:mod:challenge:q1', correct_answer: 'Yes', domain: 'LISTENING', context_id: 'office', question_data: { course_review: { audio_url: 'audio/example.mp3' } } }] });
  });
});
