import {
  WritingTask,
  writingProfile,
  WRITING_CRITERIA,
} from './writing-grading.util';
import { WRITING_GRAMMAR_RULES } from './writing-learning.util';
import {
  TASK_OUTCOMES,
  usesWritingTaskPolicy,
  writingRequirements,
  WRITING_CRITERIA_BANDS,
  WRITING_ERROR_SEVERITIES,
} from './writing-score-policy.util';
import { writingSentences } from './writing-sentences.util';

export function writingOutputSchema(
  task: WritingTask,
): Record<string, unknown> {
  const profile = writingProfile(task);
  const string = { type: 'string' },
    nullableString = { type: ['string', 'null'] };
  const object = (properties: Record<string, unknown>) => ({
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const strings = (maxItems: number) => ({
    type: 'array',
    items: string,
    maxItems,
  });
  const targets = task.learning_targets || [];
  // Evidence-First, Band-First, Score-Last ordering:
  // Forces the LLM to enumerate all visual facts, requirement fulfillment, grammar errors
  // (with severity), weaknesses, criteria feedback, and discrete bands BEFORE committing scores.
  return object({
    ...(task.exercise_type === 'DESCRIBE_PICTURE' && (task.task_image_id || task.task_image?.data) ? {
      visual_assessment: object({ sentences: object(Object.fromEntries(writingSentences(task.student_submission).map(sentence => [sentence.id,
        object({ status: { type: 'string', enum: ['SUPPORTED', 'UNVERIFIABLE', 'CONTRADICTED', 'NOT_VISUAL'] }, reason: string }),
      ]))) }),
    } : {}),
    ...(usesWritingTaskPolicy({ grading_version: profile.version }) ? {
      task_assessment: object({
        outcome: { type: 'string', enum: [...TASK_OUTCOMES] },
        reason: string,
        requirements: { type: 'array', items: object({
          requirement_id: { type: 'string', enum: writingRequirements(task).map(r => r.id) },
          status: { type: 'string', enum: ['MET', 'PARTIAL', 'MISSING', 'UNKNOWN'] },
          evidence: strings(3),
        }) },
      }),
    } : {}),
    grammar_errors: {
      type: 'array',
      items: object({
        original: string,
        corrected: string,
        category: {
          type: 'string',
          enum: [
            'GRAMMAR',
            'VOCABULARY',
            'SPELLING',
            'PUNCTUATION',
            'STYLE',
            'FORMAT',
          ],
        },
        severity: {
          type: 'string',
          enum: [...WRITING_ERROR_SEVERITIES],
        },
        rule_code: {
          type: ['string', 'null'],
          enum: [...Object.keys(WRITING_GRAMMAR_RULES), null],
        },
        target_phrase: { ...nullableString, maxLength: 80 },
        explanation: string,
      }),
    },
    learning_observations: {
      type: 'array',
      maxItems: Math.max(1, targets.length),
      items: object({
        key: targets.length
          ? { type: 'string', enum: targets.map((target) => target.key) }
          : string,
        outcome: { type: 'string', enum: ['APPLIED', 'ERROR', 'NOT_OBSERVED'] },
        evidence: strings(3),
        explanation: string,
      }),
    },
    strengths: strings(3),
    weaknesses: strings(3),
    actionable_tips: strings(3),
    criteria_feedback: object(
      Object.fromEntries(
        WRITING_CRITERIA.map((key) => [
          key,
          object({ comment: string, evidence: strings(3) }),
        ]),
      ),
    ),
    criteria_bands: object(
      Object.fromEntries(
        WRITING_CRITERIA.map((key) => [
          key,
          profile.applicable.includes(key)
            ? { type: 'string', enum: [...WRITING_CRITERIA_BANDS] }
            : { type: 'null' },
        ]),
      ),
    ),
    criteria_scores: object(
      Object.fromEntries(
        WRITING_CRITERIA.map((key) => [
          key,
          profile.applicable.includes(key)
            ? { type: 'number', minimum: 0, maximum: 100 }
            : { type: 'null' },
        ]),
      ),
    ),
    raw_score:
      profile.standard === 'TOEIC'
        ? { type: 'integer', minimum: 0, maximum: profile.max_score }
        : { type: 'null' },
    score_reason: string,
    improved_version: string,
  });
}
