import {
  generateLookupFallbackCandidates,
  normalizeLookupQuery,
} from './lookup-normalization.util';

describe('lookup-normalization.util', () => {
  it('normalizes whitespace, smart quotes, and outer hyphens', () => {
    expect(normalizeLookupQuery("  Customer’s  ")).toBe("customer's");
    expect(normalizeLookupQuery('--Agreed--')).toBe('agreed');
  });

  it('prioritizes accurate regular verb & noun lemmas over false stems', () => {
    const notes = generateLookupFallbackCandidates('notes');
    expect(notes.indexOf('note')).toBeGreaterThanOrEqual(0);
    expect(notes.indexOf('note')).toBeLessThan(notes.indexOf('not'));

    const uses = generateLookupFallbackCandidates('uses');
    expect(uses.indexOf('use')).toBeGreaterThanOrEqual(0);
    expect(uses.indexOf('use')).toBeLessThan(uses.indexOf('us'));

    const gives = generateLookupFallbackCandidates('gives');
    expect(gives.indexOf('give')).toBeGreaterThanOrEqual(0);
    expect(gives.indexOf('give')).toBeLessThan(gives.indexOf('gif'));

    const using = generateLookupFallbackCandidates('using');
    expect(using.indexOf('use')).toBeGreaterThanOrEqual(0);
    expect(using.indexOf('use')).toBeLessThan(using.indexOf('us'));

    expect(generateLookupFallbackCandidates('agreed')).toContain('agree');
    expect(generateLookupFallbackCandidates('confirms')).toContain('confirm');
    expect(generateLookupFallbackCandidates('carries')).toContain('carry');
    expect(generateLookupFallbackCandidates('submitted')).toContain('submit');
    expect(generateLookupFallbackCandidates('running')).toContain('run');
    expect(generateLookupFallbackCandidates('instructions')).toContain('instruction');
  });

  it('resolves irregular verbs, contractions, possessives, and UK/US variants', () => {
    expect(generateLookupFallbackCandidates('is')).toContain('be');
    expect(generateLookupFallbackCandidates('cannot')).toContain('can');
    expect(generateLookupFallbackCandidates('went')).toContain('go');
    expect(generateLookupFallbackCandidates('children')).toContain('child');
    expect(generateLookupFallbackCandidates("customer's")).toContain('customer');
    expect(generateLookupFallbackCandidates("employees'")).toContain('employee');
    expect(generateLookupFallbackCandidates("don't")).toContain('do');
    expect(generateLookupFallbackCandidates('organiser')).toContain('organizer');
    expect(generateLookupFallbackCandidates("organiser's")).toContain('organizer');
    expect(generateLookupFallbackCandidates('organising')).toContain('organize');
    expect(generateLookupFallbackCandidates('organisations')).toContain('organization');
    expect(generateLookupFallbackCandidates('itemised')).toContain('itemize');
    expect(generateLookupFallbackCandidates('harbor')).toContain('harbour');
    expect(generateLookupFallbackCandidates('behavioral')).toContain('behavioural');
    expect(generateLookupFallbackCandidates('colorful')).toContain('colourful');
    expect(generateLookupFallbackCandidates('fulfillment')).toContain('fulfilment');
    expect(generateLookupFallbackCandidates('check-in')).toContain('check in');
  });
});
