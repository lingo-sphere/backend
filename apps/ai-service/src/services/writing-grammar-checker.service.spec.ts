import { ConfigService } from '@nestjs/config';
import {
  normalizeWritingGrammarHints,
  WritingGrammarHint,
} from '@libs/common/src/utils/writing-gec.util';
import { writingPrompts, WritingTask } from '@libs/common/src/utils/writing-grading.util';
import { locateWritingEvidence } from '@libs/common/src/utils/writing-evidence.util';
import { writingFeedbackCoverage } from '@libs/common/src/utils/writing-feedback-coverage.util';
import { WritingGrammarCheckerService } from './writing-grammar-checker.service';

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: (key: string) => values[key],
  } as unknown as ConfigService;
}

describe('Phase 1 — Writing GEC (In-Process Harper WASM)', () => {
  describe('normalizeWritingGrammarHints', () => {
    it('filters style/formatting noise, skips task keywords & proper nouns, deduplicates overlaps, and extracts containing sentence', () => {
      const text = 'Yesterday Minh go to LingoSphere office and he have two informations. Extra sentence.';
      const raw = [
        {
          span_start: text.indexOf('go'),
          span_end: text.indexOf('go') + 2,
          suggestions: ['went'],
          rule_id: 'HARPER_GRAMMAR',
          category: 'Grammar',
          message: 'Past tense verb expected with yesterday.',
          source: 'HARPER' as const,
        },
        // Overlapping lower-priority hint on same span -> dropped
        {
          span_start: text.indexOf('go'),
          span_end: text.indexOf('go') + 2,
          suggestions: ['goes'],
          rule_id: 'HARPER_MISC',
          category: 'Misc',
          message: 'Duplicate span hint.',
          source: 'HARPER' as const,
        },
        // Style noise -> dropped
        {
          span_start: text.indexOf('Extra'),
          span_end: text.indexOf('Extra') + 5,
          suggestions: ['Additional'],
          rule_id: 'Style',
          category: 'Style',
          message: 'Optional style choice.',
          source: 'HARPER' as const,
        },
        // Mid-sentence proper noun spelling false positive -> dropped
        {
          span_start: text.indexOf('Minh'),
          span_end: text.indexOf('Minh') + 4,
          suggestions: ['Mind'],
          rule_id: 'HARPER_SPELLING',
          category: 'Spelling',
          message: 'Possible spelling mistake found.',
          source: 'HARPER' as const,
        },
        // Task keyword spelling false positive -> dropped
        {
          span_start: text.indexOf('LingoSphere'),
          span_end: text.indexOf('LingoSphere') + 11,
          suggestions: ['Lingosphere'],
          rule_id: 'HARPER_SPELLING',
          category: 'Spelling',
          message: 'Possible spelling mistake found.',
          source: 'HARPER' as const,
        },
        // Valid mass noun error
        {
          span_start: text.indexOf('informations'),
          span_end: text.indexOf('informations') + 12,
          suggestions: ['information'],
          rule_id: 'HARPER_GRAMMAR',
          category: 'Grammar',
          message: 'The word information is uncountable.',
          source: 'HARPER' as const,
        },
      ];

      const normalized = normalizeWritingGrammarHints(raw, text, {
        allowedTerms: ['LingoSphere'],
        maxHints: 15,
      });

      expect(normalized).toHaveLength(2);
      expect(normalized[0].original).toBe('go');
      expect(normalized[0].suggestions).toEqual(['went']);
      expect(normalized[0].context_snippet).toBe(
        'Yesterday Minh go to LingoSphere office and he have two informations.',
      );
      expect(normalized[1].original).toBe('informations');
      expect(normalized[1].suggestions).toEqual(['information']);
    });

    it('caps total hints to maxHints in essay order', () => {
      const words = Array.from({ length: 25 }, (_, i) => `err${i}`).join(' ');
      const raw = Array.from({ length: 25 }, (_, i) => {
        const token = `err${i}`;
        const start = words.indexOf(token);
        return {
          span_start: start,
          span_end: start + token.length,
          suggestions: [`fix${i}`],
          rule_id: 'HARPER_GRAMMAR',
          category: 'Grammar',
          message: `Error ${i}`,
          source: 'HARPER' as const,
        };
      });

      const hints = normalizeWritingGrammarHints(raw, words, { maxHints: 15 });
      expect(hints).toHaveLength(15);
      for (let i = 1; i < hints.length; i++) {
        expect(hints[i].span_start).toBeGreaterThan(hints[i - 1].span_start);
      }
    });
  });

  describe('WritingGrammarCheckerService (Harper WASM)', () => {
    const sampleEssay = 'She go to school yesterday and he have an big problem with informations.';

    it('returns Harper hints when enabled', async () => {
      const harperRunner = jest.fn().mockResolvedValue([
        {
          span_start: sampleEssay.indexOf('have'),
          span_end: sampleEssay.indexOf('have') + 4,
          suggestions: ['has'],
          rule_id: 'HARPER_AGREEMENT',
          category: 'Agreement',
          message: 'Subject-verb agreement error.',
          source: 'HARPER' as const,
        },
      ]);

      const service = new WritingGrammarCheckerService(
        makeConfig({ WRITING_GEC_ENABLED: 'true' }),
        { harperRunner },
      );

      const result = await service.check(sampleEssay);
      expect(result.provider).toBe('harper');
      expect(result.hints).toHaveLength(1);
      expect(result.hints[0].original).toBe('have');
      expect(harperRunner).toHaveBeenCalledTimes(1);
    });

    it('skips checking when WRITING_GEC_ENABLED=false', async () => {
      const harperRunner = jest.fn();
      const service = new WritingGrammarCheckerService(
        makeConfig({ WRITING_GEC_ENABLED: 'false' }),
        { harperRunner },
      );

      const result = await service.check(sampleEssay);
      expect(result.provider).toBe('none');
      expect(result.hints).toEqual([]);
      expect(result.fallback_reason).toBe('GEC_DISABLED');
      expect(harperRunner).not.toHaveBeenCalled();
    });

    it('fails open with empty hints when Harper throws an unexpected error', async () => {
      const harperRunner = jest.fn().mockRejectedValue(new Error('WASM_INIT_ERROR'));
      const service = new WritingGrammarCheckerService(
        makeConfig({ WRITING_GEC_ENABLED: 'true' }),
        { harperRunner },
      );

      const result = await service.check(sampleEssay);
      expect(result.provider).toBe('none');
      expect(result.hints).toEqual([]);
      expect(result.fallback_reason).toContain('HARPER_FAILED');
    });

    it('parses Harper WASM lint objects and frees all WASM handles (span, suggestion, lint)', async () => {
      const spanFree = jest.fn();
      const sugFree = jest.fn();
      const lintFree = jest.fn();
      const start = sampleEssay.indexOf('informations');
      const end = start + 'informations'.length;

      const service = new WritingGrammarCheckerService(
        makeConfig({ WRITING_GEC_ENABLED: 'true' }),
        {
          harperLoader: async () => ({
            suggestionKind: { Replace: 0, Remove: 1, InsertAfter: 2 },
            linter: {
              lint: async () => [
                {
                  span: () => ({ start, end, free: spanFree }),
                  lint_kind: () => 'Grammar',
                  message: () => 'The word `information` is a mass noun.',
                  suggestions: () => [
                    { kind: () => 0, get_replacement_text: () => 'information', free: sugFree },
                  ],
                  free: lintFree,
                },
              ],
            },
          }),
        },
      );

      const result = await service.check(sampleEssay);
      expect(result.provider).toBe('harper');
      expect(result.hints).toHaveLength(1);
      expect(result.hints[0].original).toBe('informations');
      expect(result.hints[0].suggestions).toEqual(['information']);
      expect(spanFree).toHaveBeenCalledTimes(1);
      expect(sugFree).toHaveBeenCalledTimes(1);
      expect(lintFree).toHaveBeenCalledTimes(1);
    });
  });

  describe('writingPrompts candidate_grammar_hints & word-boundary coverage', () => {
    const baseTask: WritingTask = {
      exercise_type: 'EXPRESS_OPINION',
      grading_standard: 'PRACTICAL',
      task_prompt: 'Discuss remote work benefits.',
      student_submission: 'Remote work have many benefit for employees.',
      writing_level: 'B1',
    };

    it('keeps prompt completely unchanged when candidate_grammar_hints is omitted', () => {
      const prompt = writingPrompts(baseTask);
      const parsedUser = JSON.parse(prompt.user);
      expect(parsedUser.grammar_precheck_hints).toBeUndefined();
      expect(parsedUser.task.candidate_grammar_hints).toBeUndefined();
      expect(prompt.system).not.toContain('grammar_precheck_hints');
    });

    it('injects flagged_token + full sentence hints without polluting task object', () => {
      const hints: WritingGrammarHint[] = [
        {
          span_start: 12,
          span_end: 16,
          original: 'have',
          context_snippet: 'Remote work have many benefit for employees.',
          suggestions: ['has'],
          rule_id: 'HARPER_AGREEMENT',
          category: 'AGREEMENT',
          message: 'Verb agreement error.',
          source: 'HARPER',
        },
      ];
      const prompt = writingPrompts({ ...baseTask, candidate_grammar_hints: hints });
      const parsedUser = JSON.parse(prompt.user);
      expect(parsedUser.grammar_precheck_hints).toHaveLength(1);
      expect(parsedUser.grammar_precheck_hints[0].flagged_token).toBe('have');
      expect(parsedUser.grammar_precheck_hints[0].sentence).toBe(
        'Remote work have many benefit for employees.',
      );
      expect(parsedUser.task.candidate_grammar_hints).toBeUndefined();
      expect(prompt.system).toContain('grammar_precheck_hints');
    });

    it('resolves standalone word corrections uniquely without matching inside other words (are vs share)', () => {
      const submission = 'CEO Elena Vance are available on Wednesday. We would love to share detailed informations.';
      const improved = 'CEO Elena Vance is available on Wednesday. We would love to share detailed information.';
      const locAre = locateWritingEvidence(submission, 'are');
      const locInfo = locateWritingEvidence(submission, 'informations');

      expect(locAre.status).toBe('EXACT');
      expect(locAre.locations).toHaveLength(1);
      expect(submission.slice(locAre.locations[0].start, locAre.locations[0].end)).toBe('are');

      const coverage = writingFeedbackCoverage(
        submission,
        [
          { original: 'are', corrected: 'is', position: locAre.locations[0], locations: locAre.locations },
          { original: 'informations', corrected: 'information', position: locInfo.locations[0], locations: locInfo.locations },
        ],
        improved,
      );
      expect(coverage.complete).toBe(true);
    });
  });
});
