import { alignSpokenWords, groundedLanguageErrors, normalizeAzureAssessment, semanticSpeechEvidence } from './azure-speaking.util';

const segment = (word: string, accuracy = 45, fluency = 55) => ({ RecognitionStatus: 'Success', Duration: 1e7, NBest: [{ Display: word, Confidence: 0.9, PronunciationAssessment: { FluencyScore: fluency }, Words: [{ Word: word, Offset: 1e7, Duration: 5e6, PronunciationAssessment: { AccuracyScore: accuracy, ErrorType: 'None' }, Phonemes: [{ Phoneme: 'th', PronunciationAssessment: { AccuracyScore: 40 } }] }] }] });
describe('Azure acoustic evidence and grounded language findings', () => {
  it('aligns omissions and insertions rather than claiming a complete reading', () => {
    expect(alignSpokenWords('Please check the tire pressure', ['Please', 'the', 'pressure', 'now'])).toEqual({ omitted: ['check', 'tire'], inserted: ['now'], completeness: 60 });
  });
  it('handles repeated words without inflating completion', () => expect(alignSpokenWords('I need a tire check', ['I', 'I', 'need']).completeness).toBe(40));
  it('retains timestamps and phoneme accuracy without inventing an actual substitution', () => {
    const result = normalizeAzureAssessment([segment('think')], 12, '', 'en-US', ['provider-id']);
    expect(result).toMatchObject({ accuracy: 45, fluency: 55, completeness: null, prosody: null, transcript: 'think' });
    expect(result.words[0]).toMatchObject({ error_type: 'Mispronunciation', offset_seconds: 1, duration_seconds: 0.5, phonemes: [{ phoneme: 'th', accuracy: 40 }] });
    expect(result.words[0]).not.toHaveProperty('actual_phoneme');
  });
  it('aggregates every recognized segment, including after 30 seconds', () => {
    const late = segment('later', 85, 75); late.NBest[0].Words[0].Offset = 40e7;
    const result = normalizeAzureAssessment([segment('first'), late], 60, '', 'en-US', ['one', 'two']);
    expect(result.transcript).toBe('first later'); expect(result.accuracy).toBe(65); expect(result.fluency).toBe(65); expect(result.words[1].offset_seconds).toBe(40);
  });
  it('treats no speech as zero evidence, not a high grade', () => expect(normalizeAzureAssessment([], 4, 'hello world', 'en-US', [])).toMatchObject({ speech_status: 'NO_SPEECH', accuracy: 0, fluency: 0, completeness: 0, omitted_words: ['hello', 'world'] }));
  it('rejects malformed acoustic scores', () => { const bad = segment('think', 101); expect(() => normalizeAzureAssessment([bad], 3, '', 'en-US', [])).toThrow(); });
  it('accepts only actual same-turn quotes and rejects invented or cross-turn corrections', () => {
    const error = { turn_number: 2, original: 'he go', corrected: 'he goes', category: 'SUBJECT_VERB_AGREEMENT', explanation: 'Chủ ngữ số ít.', practice: 'Nói lại với he và she.' };
    const result = groundedLanguageErrors({ grammar_errors: [error, { ...error, original: 'she go' }, { ...error, turn_number: 4 }], vocabulary_errors: [] }, [{ turn_number: 2, transcript: 'He go to work.', reliable: true }, { turn_number: 4, transcript: 'Thank you.', reliable: true }], false);
    expect(result).toHaveLength(1); expect(result[0]).toMatchObject({ original: 'he go', source: 'AI_LANGUAGE' });
  });
  it('does not call copied reading text a learner grammar error or trust unclear STT', () => {
    const value = { grammar_errors: [{ turn_number: 0, original: 'he go', corrected: 'he goes', category: 'SVA', explanation: 'SVA', practice: 'Repeat.' }], vocabulary_errors: [] };
    expect(groundedLanguageErrors(value, [{ turn_number: 0, transcript: 'he go', reliable: true }], true)).toEqual([]);
    expect(groundedLanguageErrors(value, [{ turn_number: 0, transcript: 'he go', reliable: false }], false)).toEqual([]);
  });
  it('requires explicit error arrays so missing analysis is not shown as perfect language', () => expect(() => groundedLanguageErrors({}, [], false)).toThrow());
  it('masks weak collocations without replacing them with the model answer', () => {
    const a = normalizeAzureAssessment([segment('Half', 95), segment('Moon', 31)], 4, '', 'en-US', []);
    a.transcript = 'Yes, that would be Half Moon.';
    expect(semanticSpeechEvidence(a)).toBe('Yes, that would be [unclear].');
  });
  it('does not turn suspected STT substitutions or off-topic content into personal grammar findings', () => {
    const e = { turn_number: 4, original: 'Half Moon', corrected: 'helpful', category: 'WORD_CHOICE', explanation: 'Unknown word.', practice: 'Repeat.' };
    expect(groundedLanguageErrors({ grammar_errors: [e], vocabulary_errors: [e] }, [{ turn_number: 4, transcript: 'Half Moon', reliable: true, uncertain_words: ['Moon'] }], false)).toEqual([]);
  });
});
