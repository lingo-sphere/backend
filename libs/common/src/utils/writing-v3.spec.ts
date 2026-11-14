import { normalizeWritingRubric } from './writing-rubric.util';
import { locateWritingEvidence } from './writing-evidence.util';
import {
  validatedWritingResult,
  writingProfile,
  writingPrompts,
} from './writing-grading.util';
import { writingOutputSchema } from './writing-output-schema.util';
import { feedbackTask, feedbackOutput } from './writing-feedback.test-fixtures';
import { SaveWritingAdminDto } from '@apps/practice-service/src/modules/core/dto/writing-admin.dto';
import { validatedInput } from './ipa-admin.util';

describe('Writing v3 rubric, historical policy, evidence and taxonomy', () => {
  it('accepts legacy rubric HTTP payloads before DTO defaults can turn missing weights into conflicting zeros', () => {
    const dto = validatedInput(SaveWritingAdminDto, { title: 'Legacy payload', exercise_type: 'DESCRIBE_PICTURE', rubric: { task_achievement: 25, grammatical_accuracy: 25, lexical_resource: 25, coherence_cohesion: 25 } });
    expect(dto.rubric.grammar).toBe(25);
    expect(dto.rubric.vocabulary).toBe(25);
    expect(writingProfile(dto).weights.grammatical_accuracy).toBe(25);
  });
  it('uses the same approved email weights in admin HTTP validation and runtime grading', () => {
    const rubric = { task_achievement: 30, organization_layout: 20, lexical_resource: 25, grammatical_accuracy: 25 };
    const dto = validatedInput(SaveWritingAdminDto, { title: 'Legacy email', exercise_type: 'WRITE_EMAIL', rubric });
    expect(writingProfile(dto).weights).toEqual(writingProfile({ exercise_type: 'WRITE_EMAIL', rubric }).weights);
  });
  const legacy = {
    task_achievement: 25,
    grammatical_accuracy: 25,
    lexical_resource: 25,
    coherence_cohesion: 25,
  };
  it('repairs legacy aliases for new work, preserves the exact historical v2 result and ignores LLM overall', () => {
    const task = { ...feedbackTask, rubric: legacy };
    const raw: any = feedbackOutput();
    raw.raw_score = 99;
    raw.overall_score = 99;
    raw.criteria_scores = {
      task_achievement: 80,
      grammatical_accuracy: 40,
      lexical_resource: 70,
      coherence: 80,
      naturalness: 60,
      register: 70,
    };
    expect(validatedWritingResult(raw, task)).toMatchObject({
      overall_score: 68,
      grading_version: 'writing-v3',
    });
    const historical = validatedWritingResult(raw, {
      ...task,
      grading_version: 'writing-v2',
    });
    expect(historical).toMatchObject({
      overall_score: 80,
      grading_version: 'writing-v2',
    });
    expect(validatedWritingResult(historical, task).overall_score).toBe(80);
    expect(
      validatedWritingResult(raw, {
        ...task,
        rubric: Object.fromEntries(Object.entries(legacy).reverse()),
      }).overall_score,
    ).toBe(68);
  });
  it('uses the approved email policy without silently treating layout as coherence', () => {
    const result = normalizeWritingRubric(
      {
        task_achievement: 30,
        organization_layout: 20,
        lexical_resource: 25,
        grammatical_accuracy: 25,
      },
      'WRITE_EMAIL',
    );
    expect(result).toEqual({
      policy: 'EMAIL_LEGACY_REVIEWED_V3',
      rubric: {
        task_achievement: 35,
        grammar: 15,
        vocabulary: 10,
        coherence_cohesion: 15,
        naturalness: 10,
        register: 15,
      },
    });
  });
  it.each([
    { grammar: 0, grammatical_accuracy: 25 },
    { grammatical_accuracy: 25, grammar: 0 },
    { task_achievement: 25, grammar: 0, vocabulary: 0, coherence_cohesion: 25 },
    { task_achievement: 25, grammar: NaN },
    { organization_layout: 20, coherence_cohesion: 20 },
    { unknown: 100 },
  ])('rejects incomplete, conflicting or unrecognized rubric %j', (rubric) => {
    expect(() => normalizeWritingRubric(rubric, 'DESCRIBE_PICTURE')).toThrow();
  });
  it('uses explicit defaults for an unconfigured rubric and keeps explicit zero diagnostics', () => {
    expect(
      writingProfile({ ...feedbackTask, rubric: {} }).weights
        .grammatical_accuracy,
    ).toBe(20);
    expect(
      writingProfile({
        ...feedbackTask,
        rubric: { task_achievement: 100, grammar: 0, vocabulary: 0 },
      }).weights.grammatical_accuracy,
    ).toBe(0);
    expect(
      writingProfile({ ...feedbackTask, exercise_type: 'SENTENCE_COMPLETION' })
        .weights.coherence,
    ).toBe(0);
  });
  it.each([
    'DESCRIBE_PICTURE',
    'WRITE_EMAIL',
    'EXPRESS_OPINION',
    'SENTENCE_COMPLETION',
  ])('keeps coherent type defaults for %s', (exercise_type) => {
    const profile = writingProfile({ exercise_type });
    expect(Object.values(profile.weights).reduce((a, b) => a + b, 0)).toBe(100);
  });
  it('keeps TOEIC holistic scoring separate from diagnostic averages', () => {
    const task: any = { ...feedbackTask, grading_standard: 'TOEIC' };
    const raw: any = feedbackOutput(task);
    raw.raw_score = 4;
    expect(validatedWritingResult(raw, task)).toMatchObject({
      raw_score: 4,
      max_score: 5,
      overall_score: 80,
    });
  });
  it('accepts nine independently sourced errors rather than imposing six', () => {
    const content = Array.from(
      { length: 9 },
      (_, i) => `Person${i} walk to school.`,
    ).join(' ');
    const task = { ...feedbackTask, student_submission: content },
      raw: any = feedbackOutput(task);
    raw.grammar_errors = Array.from({ length: 9 }, (_, i) => ({
      original: `Person${i} walk`,
      corrected: `Person${i} walks`,
      category: 'GRAMMAR',
      rule_code: 'SUBJECT_VERB_AGREEMENT',
      explanation: 'Singular subject agreement.',
    }));
    const saved = validatedWritingResult(raw, task);
    expect(saved.grammar_errors).toHaveLength(9);
    for (const error of saved.grammar_errors as any[])
      expect(content.slice(error.position.start, error.position.end)).toBe(
        error.original,
      );
    expect(
      (writingOutputSchema(task) as any).properties.grammar_errors.maxItems,
    ).toBeUndefined(); // Resource bound is enforced by the validator; avoids Gemini schema-state expansion.
    expect(writingPrompts(task).system).not.toContain('Maximum 6 errors');
  });
  it.each([
    ['GRAMMAR', 'WORD_FORM', 'VOCABULARY'],
    ['GRAMMAR', 'ADJECTIVE_MEANING', 'VOCABULARY'],
    ['GRAMMAR', 'VERB_FORM', 'GRAMMAR'],
    ['GRAMMAR', 'CAPITALIZATION', 'SPELLING'],
    ['STYLE', 'WORD_CHOICE', 'STYLE'],
  ])(
    'classifies %s/%s as %s without turning style into an error',
    (category, rule_code, expected) => {
      const raw: any = feedbackOutput();
      raw.grammar_errors[0] = { ...raw.grammar_errors[0], category, rule_code };
      expect(
        validatedWritingResult(raw, feedbackTask).grammar_errors[0].category,
      ).toBe(expected);
    },
  );
  it('deduplicates equivalent entries but preserves independently supported overlapping corrections', () => {
    const raw: any = feedbackOutput();
    raw.grammar_errors.push({ ...raw.grammar_errors[0] });
    expect(
      validatedWritingResult(raw, feedbackTask).grammar_errors,
    ).toHaveLength(1);
  });
  it('preserves a correct response with no fabricated errors', () => {
    const task = {
        ...feedbackTask,
        student_submission:
          'I am looking at the paintings and enjoy their colours.',
      },
      raw: any = feedbackOutput(task);
    raw.grammar_errors = [];
    expect(validatedWritingResult(raw, task).grammar_errors).toEqual([]);
  });
  it.each([
    ['I\tam here.', 'I am here', 'I\tam here'],
    ['Cafe\u0301 is open.', 'Café', 'Cafe\u0301'],
    ['😀 She goes.', 'She goes', 'She goes'],
  ])(
    'resolves %j without editing the source text',
    (content, quote, original) => {
      const result = locateWritingEvidence(content, quote);
      expect(result.original).toBe(original);
      expect(result.locations).toHaveLength(1);
      expect(
        content.slice(result.locations[0].start, result.locations[0].end),
      ).toBe(original);
    },
  );
  it('does not invent a unique offset for a repeated phrase', () => {
    expect(
      locateWritingEvidence('She goes. She goes.', 'She goes'),
    ).toMatchObject({
      status: 'AMBIGUOUS',
      locations: [
        { start: 0, end: 8 },
        { start: 10, end: 18 },
      ],
    });
  });
  it('rejects punctuation drift and ambiguous normalized text with different source spellings', () => {
    expect(locateWritingEvidence('Hello, world.', 'Hello world').status).toBe(
      'INVALID',
    );
    expect(locateWritingEvidence('I\tam. I  am.', 'I am').status).toBe(
      'INVALID',
    );
  });
  it('sanitizes evidence without modifying a criterion score or SRS evidence eligibility', () => {
    const raw = feedbackOutput();
    raw.criteria_feedback.coherence.evidence = ['Invented text'];
    const saved = validatedWritingResult(raw, feedbackTask);
    expect(saved.criteria_scores).toEqual(raw.criteria_scores);
    expect(validatedWritingResult(saved, feedbackTask)).toEqual(saved);
  });
  it('deduplicates the same minimal edit quoted at different widths, but keeps distinct overlapping edits', () => {
    const task = {
        ...feedbackTask,
        student_submission: 'The boys is play football.',
      },
      raw: any = feedbackOutput(task);
    raw.grammar_errors = [
      {
        original: 'The boys is',
        corrected: 'The boys are',
        category: 'GRAMMAR',
        explanation: 'Agreement',
      },
      {
        original: 'is',
        corrected: 'are',
        category: 'GRAMMAR',
        explanation: 'Same agreement edit',
      },
      {
        original: 'is play',
        corrected: 'is playing',
        category: 'GRAMMAR',
        explanation: 'Progressive verb form',
      },
    ];
    expect(validatedWritingResult(raw, task).grammar_errors).toHaveLength(2);
  });
});
