import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_WRITING_GEC_MAX_HINTS,
  normalizeWritingGrammarHints,
  RawWritingGrammarHint,
  WritingGecCheckResult,
} from '@libs/common/src/utils/writing-gec.util';

export interface WritingGecCheckOptions {
  allowedTerms?: string[];
  maxHints?: number;
}

type HarperRunner = (text: string) => Promise<RawWritingGrammarHint[]>;
type HarperLinterLoader = () => Promise<{
  linter: { lint(text: string): Promise<any[]> };
  suggestionKind?: { Replace?: number; Remove?: number; InsertAfter?: number };
}>;

// Preserve native dynamic ESM import when NestJS compiles to CommonJS.
const dynamicImport = new Function('specifier', 'return import(specifier)') as (
  specifier: string,
) => Promise<any>;

@Injectable()
export class WritingGrammarCheckerService implements OnModuleInit {
  private readonly logger = new Logger(WritingGrammarCheckerService.name);

  private harperLinterPromise?: Promise<any>;
  private harperSuggestionKind?: { Replace?: number; Remove?: number; InsertAfter?: number };

  private readonly customHarperRunner?: HarperRunner;
  private readonly customHarperLoader?: HarperLinterLoader;

  constructor(
    @Optional() private readonly config?: ConfigService,
    @Optional()
    deps?: {
      harperRunner?: HarperRunner;
      harperLoader?: HarperLinterLoader;
    },
  ) {
    this.customHarperRunner = deps?.harperRunner;
    this.customHarperLoader = deps?.harperLoader;
  }

  onModuleInit() {
    // Non-blocking warm-up on service boot so the first user request after redeploy has zero WASM cold-start delay.
    if (process.env.JEST_WORKER_ID || process.env.NODE_ENV === 'test' || !this.enabled()) return;
    void this.warmUp();
  }

  private async warmUp(): Promise<void> {
    try {
      await this.runHarper('She go to school yesterday.');
      this.logger.log('Writing GEC warm-up OK: Harper WASM ready');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Writing GEC Harper warm-up skipped: ${msg}`);
    }
  }

  private getSetting(key: string): string | undefined {
    const fromConfig = this.config?.get<string>(key);
    return fromConfig !== undefined ? String(fromConfig) : process.env[key];
  }

  enabled(): boolean {
    return this.getSetting('WRITING_GEC_ENABLED') !== 'false';
  }

  private async getHarperLinter(): Promise<any> {
    if (!this.harperLinterPromise) {
      this.harperLinterPromise = (async () => {
        if (this.customHarperLoader) {
          const loaded = await this.customHarperLoader();
          this.harperSuggestionKind = loaded.suggestionKind;
          return loaded.linter;
        }
        const harper = await dynamicImport('harper.js');
        const binaryModule = await dynamicImport('harper.js/binaryInlined');
        this.harperSuggestionKind = harper.SuggestionKind;
        return new harper.LocalLinter({
          binary: binaryModule.binaryInlined || binaryModule.default,
          ...(harper.Dialect?.American !== undefined ? { dialect: harper.Dialect.American } : {}),
        });
      })().catch((err) => {
        this.harperLinterPromise = undefined;
        throw err;
      });
    }
    return this.harperLinterPromise;
  }

  private async runHarper(text: string): Promise<RawWritingGrammarHint[]> {
    if (this.customHarperRunner) {
      return this.customHarperRunner(text);
    }
    const linter = await this.getHarperLinter();
    const lints = await linter.lint(text);
    const results: RawWritingGrammarHint[] = [];

    for (const lint of lints || []) {
      let span: any;
      let rawSuggestions: any[] = [];
      try {
        span = lint.span();
        const start = Number(span.start);
        const end = Number(span.end);
        const kind = typeof lint.lint_kind === 'function' ? String(lint.lint_kind()) : 'Grammar';
        const message = typeof lint.message === 'function' ? String(lint.message()) : '';
        rawSuggestions = typeof lint.suggestions === 'function' ? lint.suggestions() : [];

        const suggestions: string[] = [];
        for (const s of rawSuggestions) {
          try {
            const sKind = typeof s.kind === 'function' ? s.kind() : 0;
            if (this.harperSuggestionKind && sKind === this.harperSuggestionKind.Remove) {
              suggestions.push('(remove)');
            } else if (typeof s.get_replacement_text === 'function') {
              const replacement = String(s.get_replacement_text() || '').trim();
              if (replacement) suggestions.push(replacement);
            }
          } finally {
            if (typeof s?.free === 'function') s.free();
          }
        }

        results.push({
          span_start: start,
          span_end: end,
          suggestions: suggestions.slice(0, 3),
          rule_id: `HARPER_${kind.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`,
          category: kind,
          message,
          source: 'HARPER',
        });
      } finally {
        if (typeof span?.free === 'function') span.free();
        if (typeof lint?.free === 'function') lint.free();
      }
    }

    return results;
  }

  /**
   * In-process Harper WASM GEC pre-check (100% free & open-source, zero Docker/network dependency).
   * Always fail-open (returns empty hints rather than blocking essay grading).
   */
  async check(text: string, options?: WritingGecCheckOptions): Promise<WritingGecCheckResult> {
    const startedAt = Date.now();
    const trimmed = String(text || '');
    if (!this.enabled() || trimmed.trim().length < 5) {
      return {
        provider: 'none',
        hints: [],
        latency_ms: Date.now() - startedAt,
        fallback_reason: !this.enabled() ? 'GEC_DISABLED' : 'TEXT_TOO_SHORT',
      };
    }

    const boundedText = trimmed.slice(0, 12000);
    const maxHints = options?.maxHints ?? DEFAULT_WRITING_GEC_MAX_HINTS;

    try {
      const rawHints = await this.runHarper(boundedText);
      const hints = normalizeWritingGrammarHints(rawHints, boundedText, {
        maxHints,
        allowedTerms: options?.allowedTerms,
      });
      return {
        provider: 'harper',
        hints,
        latency_ms: Date.now() - startedAt,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Writing GEC Harper failed (fail-open): ${msg}`);
      return {
        provider: 'none',
        hints: [],
        latency_ms: Date.now() - startedAt,
        fallback_reason: `HARPER_FAILED:${msg.slice(0, 60)}`,
      };
    }
  }
}
