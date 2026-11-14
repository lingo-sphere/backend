import { AssessmentProgressService } from './assessment-progress.service';
import { courseAssessmentSnapshot } from './course-assessment.util';

describe('Course question skill → frozen grading', () => {
  it('classifies labeled legacy sections before freezing and returns authoritative skills for incorrect answers', () => {
    const source = {
      category: 'TOEIC_LR',
      final_test_questions: [
        { question_text: '[🎧 ĐỀ KIỂM TRA NGHE - LISTENING] Câu 1', options: ['Yes', 'No'], correct_answer: 'A' },
        { question_text: '[📖 ĐỀ KIỂM TRA ĐỌC - READING] Câu 2', options: ['Monday', 'Tuesday'], correct_answer: 'B' },
      ],
    };
    const frozen = courseAssessmentSnapshot(source, 'final', 'final-test');
    expect(frozen.questions.map(q => q.skill_type)).toEqual(['LISTENING', 'READING']);
    const service = Object.create(AssessmentProgressService.prototype) as any;
    const graded = service.gradeTestQuestions(frozen.questions, [{ question_index: 0, selected_index: 1 }, { question_index: 1, selected_index: 1 }]);
    expect(graded).toMatchObject({ calculatedScore: 50, correctCount: 1, totalQuestions: 2 });
    expect(graded.wrongs).toHaveLength(1);
    expect(graded.wrongs[0]).toMatchObject({ question_number: 1, skill_type: 'LISTENING', domain: 'LISTENING' });
    expect(graded.gradedQuestions[1]).toMatchObject({ skill_type: 'READING', domain: 'READING', is_correct: true });
    expect(source.final_test_questions[0]).not.toHaveProperty('skill_type');
  });
  it('does not create a Reading classification from a bare photo or an unrelated shared audio', () => {
    expect(() => courseAssessmentSnapshot({ final_test_audio_url: 'shared.wav', final_test_questions: [{ question_text: 'No skill', image_url: 'photo.jpg' }] }, '', 'final-test')).toThrow('chưa được phân loại');
  });
  it('keeps Listening and Reading recommendations distinct when AI is unavailable', async () => {
    const service = Object.assign(Object.create(AssessmentProgressService.prototype), {
      discoveryClientService: { callService: jest.fn().mockRejectedValue(new Error('AI unavailable')) },
      logger: { warn: jest.fn() },
    }) as AssessmentProgressService;
    const result = await service.explainTestMistakes('learner', 'course', {
      wrong_questions: ['LISTENING', 'READING'].map(skill => ({ skill_type: skill, question_text: 'Question', user_selected_answer: 'B', correct_answer: 'A' })),
    });
    expect(result.explanations.map(item => item.recommended_topic)).toEqual(['Nghe (Listening)', 'Đọc (Reading)']);
    expect(result.explanations[0].study_focus).toContain('audio');
    expect(result.explanations[1].study_focus).toContain('Đọc lại');
    expect(result.summary).toContain('chưa trả được');
  });
});
