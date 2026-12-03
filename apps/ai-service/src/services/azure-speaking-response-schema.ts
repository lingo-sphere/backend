const text = { type: 'STRING' }, number = { type: 'NUMBER', minimum: 0, maximum: 100 };
const array = (items: any) => ({ type: 'ARRAY', items });
const object = (properties: Record<string, any>) => ({ type: 'OBJECT', properties, required: Object.keys(properties) });
const languageKeys = ['grammatical_accuracy', 'lexical_resource', 'task_achievement', 'naturalness'];
export function azureSpeakingResponseSchema(dialogue: boolean, controlled: boolean, toeic: boolean) {
  const scores = object(Object.fromEntries(languageKeys.map(key => [key, controlled && ['grammatical_accuracy', 'lexical_resource', 'naturalness'].includes(key) ? { ...number, nullable: true } : number])));
  const feedback = object(Object.fromEntries(languageKeys.map(key => [key, object({ comment: text, evidence: array(text) })])));
  const error = (categories: string[]) => array(object({ turn_number: { type: 'INTEGER' }, original: text, corrected: text, category: { type: 'STRING', enum: categories }, explanation: text, practice: text }));
  const control = !controlled ? { language_control: object(Object.fromEntries(['grammatical_accuracy', 'lexical_resource'].map(key => [key, { type: 'STRING', enum: Object.keys(SPEAKING_LANGUAGE_BANDS) }]))) } : {};
  return object({
    ...(!dialogue && !controlled ? { task_assessment: object({ outcome: { type: 'STRING', enum: ['ON_TASK','PARTIAL','OFF_TOPIC','UNGRADABLE','UNCERTAIN'] }, reason: text,
      requirements: array(object({ requirement_id: text, status: { type: 'STRING', enum: ['MET','PARTIAL','MISSING','UNKNOWN'] }, evidence: array(text) })) }) } : {}),
    ...(!dialogue && !controlled ? { goal_accomplished: { type: 'STRING', enum: ['YES', 'PARTIAL', 'NO', 'UNCERTAIN'] }, missing_content: array(text) } : {}),
    detailed_feedback: text, strengths: array(text), weaknesses: array(text), actionable_tips: array(text), covered_ideas: array(text), missing_ideas: array(text),
    grammar_errors: error(['TENSE', 'SUBJECT_VERB_AGREEMENT', 'ARTICLE', 'PREPOSITION', 'WORD_ORDER', 'PLURAL_SINGULAR', 'PRONOUN', 'VERB_FORM', 'SENTENCE_STRUCTURE']),
    vocabulary_errors: error(['WORD_CHOICE', 'COLLOCATION', 'WORD_FORM', 'MEANING', 'REGISTER']),
    ...(toeic ? { raw_score: { type: 'INTEGER', minimum: 0, maximum: 5 } } : {}),
    ...(dialogue ? { turn_evaluations: array(object({ ...control, turn_number: { type: 'INTEGER' }, goal_accomplished: { type: 'STRING', enum: ['YES', 'PARTIAL', 'NO'] }, missing_content: array(text), criteria_scores: scores, criteria_feedback: feedback, feedback: text, better_alternative: text })) } : { ...control, criteria_scores: scores, criteria_feedback: feedback }),
  });
}
import { SPEAKING_LANGUAGE_BANDS } from '@libs/common/src/utils/speaking-calibration.util';
