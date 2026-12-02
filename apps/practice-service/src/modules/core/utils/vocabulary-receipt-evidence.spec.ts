import { vocabularyReceiptEvidence } from './vocabulary-receipt-evidence';
describe('vocabulary receipt source validation', () => {
  const event = {event_id:`vocabulary:${'a'.repeat(24)}`,session_id:'a'.repeat(24),user_id:'learner',session_type:'REVIEW',study_date:'2026-12-01',
    timestamp:'2026-11-30T18:00:00Z',duration_seconds:30,vocab_reviewed:2,quiz_attempts:3,quiz_correct:1,self_ratings:2};
  it('uses original event completion day, never receipt delivery time', () => {
    expect(vocabularyReceiptEvidence(event).occurred_at.toISOString()).toBe('2026-11-30T18:00:00.000Z');
  });
  it('keeps quiz accuracy separate from self ratings', () => {
    expect(vocabularyReceiptEvidence(event).event.quiz_correct).toBe(1);
  });
  it.each([{quiz_correct:4},{duration_seconds:-1},{study_date:'2026-11-30'},{timestamp:'invalid'},{session_id:'invalid'}])('rejects inconsistent source %j', invalid => {
    expect(() => vocabularyReceiptEvidence({...event,...invalid})).toThrow();
  });
});
