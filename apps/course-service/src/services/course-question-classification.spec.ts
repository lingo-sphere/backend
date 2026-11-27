import { ModuleTestQuestionSchema } from '../schemas/course-module.schema';
import { LessonQuestionSchema } from '../schemas/lesson-question.schema';
import { QuizService } from './quiz.service';
import { normalizeCourseQuestions } from './course-question-normalizer';
import { Schema, model, Types } from 'mongoose';

describe('course question classification', () => {
  it('preserves skill, context and grammar metadata in the embedded course test schema', () => {
    const TestModel = model('CourseClassificationFixture', new Schema({ questions: [ModuleTestQuestionSchema] }));
    const doc = new TestModel({ questions: normalizeCourseQuestions([{ id: 'q-stable', question_text: 'Choose a tense', options: ['A', 'B'], correct_answer: 'A', skill_type: 'READING', context_id: 'context-1', grammar_knowledge_id: 'grammar-1', exercise_type: 'VERB_TENSE' }]) });
    expect(doc.validateSync()).toBeUndefined();
    expect(doc.toObject().questions[0]).toMatchObject({ id: 'q-stable', skill_type: 'READING', context_id: 'context-1', grammar_knowledge_id: 'grammar-1', exercise_type: 'VERB_TENSE' });
  });

  it('persists and returns quiz classifications without exposing the answer', async () => {
    const id = new Types.ObjectId().toString();
    const payload = { question_type: 'MULTIPLE_CHOICE', prompt: 'Test', options: [{ key: 'A', text: 'Yes' }], correct_option: 'A', domain: 'GRAMMAR', context_id: 'context-1', grammar_knowledge_id: 'grammar-1', exercise_type: 'VERB_TENSE' };
    const rows = [{ ...payload, lesson_id: id }];
    const questions: any = { countDocuments: jest.fn().mockResolvedValue(0), create: jest.fn(async (v) => v), find: jest.fn(() => ({ sort: () => ({ lean: () => ({ exec: async () => rows }) }) })) };
    const lessons: any = { findById: jest.fn().mockResolvedValue({}) };
    const service = new QuizService(lessons, questions, {} as any);
    expect(await service.createQuestion(id, payload)).toMatchObject(payload);
    const [result] = await service.getLessonQuestions(id);
    expect(result).toMatchObject({ domain: 'GRAMMAR', context_id: 'context-1', grammar_knowledge_id: 'grammar-1', exercise_type: 'VERB_TENSE' });
    expect(result).not.toHaveProperty('correct_option');
    expect(LessonQuestionSchema.path('context_id')).toBeDefined();
  });
});
