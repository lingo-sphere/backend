import { writingFeedbackCoverage as audit } from './writing-feedback-coverage.util';

describe('Writing correction coverage', () => {
  it('detects an unexplained correction in the reference', () => {
    expect(audit('Students is sitting. Everybody look happy.', [{ original: 'Students is', corrected: 'Students are' }],
      'Students are sitting. Everybody looks happy.').reason).toBe('UNEXPLAINED_REWRITE');
  });
  it('accepts all independent explained corrections', () => {
    expect(audit('Students is sitting. Everybody look happy.', [{ original: 'Students is', corrected: 'Students are' },
      { original: 'Everybody look', corrected: 'Everybody looks' }], 'Students are sitting. Everybody looks happy.').complete).toBe(true);
  });
  it('does not infer which duplicate quotation was meant', () => {
    expect(audit('He go. He go.', [{ original: 'He go', corrected: 'He goes' }], 'He goes. He go.').reason).toBe('AMBIGUOUS_CORRECTIONS');
  });
  it('uses exact verified positions for repeated quotations', () => {
    expect(audit('He go. He go.', [{ original: 'He go', corrected: 'He goes', position: { start: 7, end: 12 } }], 'He go. He goes.').complete).toBe(true);
  });
  it('deduplicates equivalent broad and narrow edits', () => {
    expect(audit('He go home.', [{ original: 'He go', corrected: 'He goes' }, { original: 'go', corrected: 'goes' }], 'He goes home.').complete).toBe(true);
  });
  it('allows independent minimal edits even when the surrounding quotes overlap', () => {
    expect(audit('He go home.', [{ original: 'He go home', corrected: 'He goes home' }, { original: 'go home', corrected: 'go home today' }], 'He goes home today.').complete).toBe(true);
  });
  it('requires review for contradictory overlapping replacements', () => {
    expect(audit('He go home.', [{ original: 'go', corrected: 'goes' }, { original: 'go', corrected: 'went' }], 'He goes home.').complete).toBe(false);
  });
  it('ignores whitespace-only formatting but requires explanations for optional word changes', () => {
    expect(audit('They work.\nThey learn.', [], 'They work. They learn.').complete).toBe(true);
    expect(audit('They work.', [], 'They collaborate.').complete).toBe(false);
  });
});
