import { courseSkillEvidence, resolveCourseQuestionSkill } from './course-question-skill.util';

describe('Course skill evidence', () => {
  it('recognizes emoji section headers and TOEIC parts without guessing from photographs', () => {
    expect(resolveCourseQuestionSkill({ question_text: '[🎧 ĐỀ KIỂM TRA NGHE - LISTENING] Câu 1', image_url: 'photo.jpg' } as never)).toBe('LISTENING');
    expect(resolveCourseQuestionSkill({ question_text: '[📖 PHẦN II: ĐỀ THI ĐỌC - READING EXAM] Câu 16' })).toBe('READING');
    expect(resolveCourseQuestionSkill({ question_text: '[Part 1] Look at the picture' })).toBe('LISTENING');
    expect(resolveCourseQuestionSkill({ part_number: 7 })).toBe('READING');
    expect(resolveCourseQuestionSkill({ question_text: 'Listen to the grammar explanation.' })).toBeUndefined();
    expect(resolveCourseQuestionSkill({ media_url: 'picture.jpg' })).toBeUndefined();
  });
  it('keeps explicit skills, recognizes per-question audio, and surfaces conflicting section evidence', () => {
    expect(resolveCourseQuestionSkill({ skill_type: ' reading ', media_url: 'explanation.mp3' })).toBe('READING');
    expect(resolveCourseQuestionSkill({ media_url: 'listen.wav?version=2' })).toBe('LISTENING');
    expect(courseSkillEvidence({ question_text: '[LISTENING Part 7]' })).toBeUndefined();
    expect(resolveCourseQuestionSkill({ question_type: 'SPEAKING' })).toBe('SPEAKING');
    expect(resolveCourseQuestionSkill({ skill_type: 'NOT_A_SKILL' })).toBeUndefined();
  });
});
