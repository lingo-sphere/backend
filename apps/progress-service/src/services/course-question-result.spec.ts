import { AssessmentProgressService } from './assessment-progress.service';

describe('course assessment question classification', () => {
  it('keeps stable source IDs and taxonomy for a wrong answer', () => {
    const service: any = Object.create(AssessmentProgressService.prototype);
    const q = { id: 'question-42', question_text: 'Choose a tense', options: ['had', 'has'], correct_answer: 'A', skill_type: 'READING', context_id: 'office', grammar_knowledge_id: 'tense', exercise_type: 'VERB_TENSE', part_number: 5 };
    const result = service.gradeTestQuestions([q], [{ question_id: 'question-42', selected_index: 1 }]);
    expect(result.correctCount).toBe(0);
    expect(result.gradedQuestions[0]).toMatchObject({ question_id: 'question-42', skill_type: 'READING', is_correct: false });
    expect(result.wrongs[0]).toMatchObject({ question_id: 'question-42', domain: 'READING', context_id: 'office', grammar_knowledge_id: 'tense', exercise_type: 'VERB_TENSE', part_number: 5 });
  });
});
