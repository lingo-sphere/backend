import { AiStage, measureAiStage } from '@libs/common/src/utils/ai-telemetry.util';
import { AiProviderLimiterService } from './ai-provider-limiter.service';
import { budgetDelay, budgetSignal, currentRequestBudget, runWithRequestBudget, throwIfBudgetExpired, DEFAULT_MULTIMODAL_BUDGET_MS, PROVIDER_HTTP_TIMEOUT_MS } from '@libs/common/src/utils/request-budget.util';
import { ProviderTextResponse, geminiTextResponse, estimateProviderCost } from '@libs/common/src/utils/ai-provider-usage.util';
/**
 * @file ai-engine.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-engine
 */

import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { createHash } from 'crypto';
import { RedisService } from '@libs/common/src';
import { AiSetting, AiSettingDocument } from '@apps/ai-service/src/schemas/ai-setting.schema';
import { AiModel, AiModelDocument } from '@apps/ai-service/src/schemas/ai-model.schema';

export interface AiCompletionResult<T = Record<string, unknown>> {
  speaking_progress?: { completed_turns: number[]; pending_turns: number[] };
  text: string;
  json?: T | null;
  model: string;
  provider?: string;
  primary_provider?: string;
  fallback_used?: boolean;
  credential_fallback_used?: boolean;
  metrics_estimated?: boolean;
  tokens_estimated?: boolean;
  cost_estimated?: boolean;
  finish_reason?: string;
  provider_model_version?: string;
  cached_input_tokens?: number;
  thinking_tokens?: number;
  pricing_source?: string;
  pricing_version?: string;
  tokens_used: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  processing_time_ms: number;
  success: boolean;
  error?: string;
}

export interface AiExecutionOptions {
  /** Bound interactive requests without changing retry policy for other workloads. */
  max_provider_attempts?: number;
  retry_transient_errors?: boolean;
  /** Internal per-attempt deadline; preserves time for other configured targets. */
  provider_timeout_ms?: number;
  response_schema?: Record<string, unknown>;
  model_override?: string;
  api_key_override?: string;
  use_verification_model?: boolean;
  temperature?: number;
  max_tokens?: number;
  thinking_budget?: number;
  reasoning_effort?: 'none' | 'low' | 'medium';
}

export interface ChatMessagePayload {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface GeminiPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GeminiCandidate {
  content?: {
    parts?: Array<{ text?: string }>;
    role?: string;
  };
  finishReason?: string;
}

export interface GeminiGenerateResponse {
  candidates?: GeminiCandidate[];
}

export interface GroqChoice {
  message?: {
    role: string;
    content: string;
  };
  finish_reason?: string;
}

export interface GroqChatResponse {
  id?: string;
  choices?: GroqChoice[];
}

export interface AiProviderConfigResult {
  primary_provider: string;
  fallback_provider: string;
  gemini_model: string;
  groq_model: string;
  updated_at?: Date;
  updated_by?: string;
}

@Injectable()
export class AiEngineService implements OnModuleInit {
  private readonly logger = new Logger(AiEngineService.name);
  private readonly geminiApiKey: string;
  private readonly geminiModel: string;
  private readonly verificationGeminiModel: string;
  private readonly verificationGeminiApiKey: string;
  private readonly groqApiKey: string;
  private readonly groqModel: string;
  private aiProvider: string;
  private providerCache: { value: string; expiresAt: number } | null = null;
  private providerConfigCache: { value: AiProviderConfigResult; expiresAt: number } | null = null;
  private readonly geminiCooldownUntil = new Map<string, number>();

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    @InjectModel(AiSetting.name) private readonly aiSettingModel: Model<AiSettingDocument>,
    @InjectModel(AiModel.name) private readonly aiModelModel: Model<AiModelDocument>,
    @Optional() private readonly limiter?: AiProviderLimiterService,
  ) {
    this.geminiApiKey = this.configService.getOrThrow<string>('gemini.apiKey');
    this.geminiModel = this.configService.getOrThrow<string>('gemini.model');
    this.verificationGeminiModel = this.configService.get<string>('AI_VERIFICATION_MODEL')?.trim() || '';
    this.verificationGeminiApiKey = this.configService.get<string>('AI_VERIFICATION_API_KEY')?.trim() || '';
    this.aiProvider = this.configService.getOrThrow<string>('gemini.provider');
    this.groqApiKey = this.configService.getOrThrow<string>('groq.apiKey');
    this.groqModel = this.configService.getOrThrow<string>('groq.model');
    this.logger.log(`🤖 2-Tier Cloud AI Engine Initialized: Default [${this.aiProvider}] | Groq [${this.groqModel}] | Gemini [${this.geminiModel}]${this.verificationGeminiModel ? ` | Verify [${this.verificationGeminiModel}]` : ''}`);
  }

  async onModuleInit(): Promise<void> {
    const active = await this.getActiveProvider();
    this.logger.log(`🤖 2-Tier Cloud AI Engine Active Provider: [${active}]`);
  }

  async getActiveProvider(): Promise<string> {
    if (this.providerCache && Date.now() < this.providerCache.expiresAt) {
      return this.providerCache.value;
    }

    try {
      const cached = await this.redisService.get<string>('ai:primary_provider');
      if (cached && (cached === 'gemini' || cached === 'groq')) {
        this.aiProvider = cached;
        this.providerCache = { value: cached, expiresAt: Date.now() + 30000 };
        return cached;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Redis error';
      this.logger.warn(`Failed to read primary provider from Redis: ${msg}`);
    }

    try {
      const setting = await this.aiSettingModel.findOne({ key: 'PRIMARY_AI_PROVIDER' }).lean();
      if (setting?.value && (setting.value === 'gemini' || setting.value === 'groq')) {
        this.aiProvider = setting.value;
        this.providerCache = { value: setting.value, expiresAt: Date.now() + 30000 };
        await this.redisService.set('ai:primary_provider', setting.value, 86400).catch(() => {});
        return setting.value;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mongo error';
      this.logger.warn(`Failed to read primary provider from MongoDB: ${msg}`);
    }

    this.providerCache = { value: this.aiProvider, expiresAt: Date.now() + 30000 };
    return this.aiProvider;
  }

  async setActiveProvider(
    provider: 'gemini' | 'groq',
    userId?: string,
  ): Promise<{ primary_provider: string; fallback_provider: string; updated_at: string }> {
    this.aiProvider = provider;
    this.providerCache = { value: provider, expiresAt: Date.now() + 30000 };
    this.providerConfigCache = null;

    try {
      await this.redisService.set('ai:primary_provider', provider, 86400);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Redis error';
      this.logger.warn(`Failed to set primary provider in Redis: ${msg}`);
    }

    await this.aiSettingModel.findOneAndUpdate(
      { key: 'PRIMARY_AI_PROVIDER' },
      {
        key: 'PRIMARY_AI_PROVIDER',
        value: provider,
        description: 'Active primary AI provider for all system requests',
        updated_by: userId,
        updated_at: new Date(),
      },
      { upsert: true, new: true },
    );

    await this.aiModelModel.updateMany(
      { provider },
      { $set: { is_primary: true, is_active: true } },
    );
    await this.aiModelModel.updateMany(
      { provider: { $ne: provider } },
      { $set: { is_primary: false } },
    );

    const fallback = provider === 'gemini' ? 'groq' : 'gemini';
    this.logger.log(`Switched active AI provider to [${provider}] (Fallback: [${fallback}]) by user [${userId || 'admin'}]`);

    return {
      primary_provider: provider,
      fallback_provider: fallback,
      updated_at: new Date().toISOString(),
    };
  }

  async getProviderConfig(): Promise<AiProviderConfigResult> {
    if (this.providerConfigCache && Date.now() < this.providerConfigCache.expiresAt) {
      return this.providerConfigCache.value;
    }

    const primary = await this.getActiveProvider();
    const fallback = primary === 'gemini' ? 'groq' : 'gemini';
    const setting = await this.aiSettingModel.findOne({ key: 'PRIMARY_AI_PROVIDER' }).lean();

    const result: AiProviderConfigResult = {
      primary_provider: primary,
      fallback_provider: fallback,
      gemini_model: this.geminiModel,
      groq_model: this.groqModel,
      updated_at: setting?.updated_at,
      updated_by: setting?.updated_by,
    };
    this.providerConfigCache = { value: result, expiresAt: Date.now() + 30000 };
    return result;
  }

  interpolatePrompt(template: string, variables: Record<string, unknown>): string {
    let result = template;
    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
      result = result.replace(regex, typeof value === 'object' ? JSON.stringify(value) : String(value));
    }
    return result;
  }

  estimateTokens(text: string): number {
    if (!text) return 0;
    return Math.ceil(text.length / 4);
  }

  calculateCostUsd(inputTokens: number, outputTokens: number): number {
    return (inputTokens * 0.0000015) + (outputTokens * 0.000002);
  }

  @AiStage(args => args[3]?.use_verification_model ? 'LLM_VERIFICATION' : 'LLM_GENERATION', 'COMPLETION')
  async generateCompletion<T = Record<string, unknown>>(
    prompt: string,
    systemPrompt?: string,
    _modelName?: string,
    options?: AiExecutionOptions,
  ): Promise<AiCompletionResult<T>> {
    if (!currentRequestBudget()) return runWithRequestBudget(Date.now() + 60000, () => this.generateCompletion<T>(prompt, systemPrompt, _modelName, options));
    throwIfBudgetExpired();
    const startTime = Date.now();
    const systemPromptText = systemPrompt ? systemPrompt : '';
    const inputTokens = this.estimateTokens(systemPromptText + prompt);
    const fullPrompt = systemPrompt ? `System: ${systemPrompt}\n\nUser: ${prompt}` : prompt;
    const currentProvider = options?.use_verification_model ? 'gemini' : await this.getActiveProvider();

    if (currentProvider === 'groq' && this.groqApiKey) {
      const groqText = await this.executeGroq(prompt, systemPrompt, { ...options, provider_timeout_ms: this.attemptTimeout(1 + this.resolveGeminiTargets(options).length) });
      if (groqText) {
        return this.buildCompletionResult<T>(groqText, `groq (${this.groqModel})`, inputTokens, startTime, {
          provider: 'groq',
          primary_provider: currentProvider,
          fallback_used: false,
        });
      }
      const geminiResult = await this.executeGeminiCascade(
        (target) => this.executeGemini(fullPrompt, { ...options, model_override: target.model, api_key_override: target.apiKey, provider_timeout_ms: target.timeoutMs }, systemPrompt, prompt),
        options,
      );
      if (geminiResult) {
        return this.buildCompletionResult<T>(geminiResult.response, `gemini (${geminiResult.model})`, inputTokens, startTime, {
          provider: 'gemini',
          primary_provider: currentProvider,
          fallback_used: true,
        });
      }
    } else {
      if (currentProvider === 'gemini') {
        const geminiResult = await this.executeGeminiCascade(
          (target) => this.executeGemini(fullPrompt, { ...options, model_override: target.model, api_key_override: target.apiKey, provider_timeout_ms: target.timeoutMs }, systemPrompt, prompt),
          options, Boolean(this.groqApiKey),
        );
        if (geminiResult) {
          return this.buildCompletionResult<T>(geminiResult.response, `gemini (${geminiResult.model})`, inputTokens, startTime, {
            provider: 'gemini',
            primary_provider: currentProvider,
            fallback_used: geminiResult.fallbackUsed,
            credential_fallback_used: geminiResult.credentialFallbackUsed,
          });
        }
      }

      if (this.groqApiKey) {
        const groqText = await this.executeGroq(prompt, systemPrompt, options);
        if (groqText) {
          return this.buildCompletionResult<T>(groqText, `groq (${this.groqModel})`, inputTokens, startTime, {
            provider: 'groq',
            primary_provider: currentProvider,
            fallback_used: currentProvider !== 'groq',
          });
        }
      }
    }

    const fallbackModel = currentProvider === 'groq' ? this.groqModel : this.geminiModel;
    return this.buildFailureResult<T>(fallbackModel, inputTokens, startTime, 'Toàn bộ Cloud AI Providers (Groq, Gemini) đều không phản hồi');
  }

  async generateChatResponse(
    messages: ChatMessagePayload[],
    _modelName?: string,
  ): Promise<AiCompletionResult> {
    if (!currentRequestBudget()) return runWithRequestBudget(Date.now() + 60000, () => this.generateChatResponse(messages, _modelName));
    throwIfBudgetExpired();
    const startTime = Date.now();
    const inputText = messages.map((m) => m.content).join(' ');
    const inputTokens = this.estimateTokens(inputText);
    const currentProvider = await this.getActiveProvider();
    const fullPrompt = messages.map((m) => `${m.role}: ${m.content}`).join('\n');

    if (currentProvider === 'groq' && this.groqApiKey) {
      const groqText = await this.executeGroqChat(messages, this.attemptTimeout(1 + this.resolveGeminiTargets().length));
      if (groqText) {
        return this.buildCompletionResult(groqText, `groq (${this.groqModel})`, inputTokens, startTime, { provider: 'groq', primary_provider: currentProvider, fallback_used: false });
      }
      const geminiResult = await this.executeGeminiCascade(
        (target) => this.executeGemini(fullPrompt, { model_override: target.model, api_key_override: target.apiKey, provider_timeout_ms: target.timeoutMs }),
      );
      if (geminiResult) {
        return this.buildCompletionResult(geminiResult.response, `gemini (${geminiResult.model})`, inputTokens, startTime, { provider: 'gemini', primary_provider: currentProvider, fallback_used: true });
      }
    } else {
      if (currentProvider === 'gemini') {
        const geminiResult = await this.executeGeminiCascade(
          (target) => this.executeGemini(fullPrompt, { model_override: target.model, api_key_override: target.apiKey, provider_timeout_ms: target.timeoutMs }),
          undefined, Boolean(this.groqApiKey),
        );
        if (geminiResult) {
          return this.buildCompletionResult(geminiResult.response, `gemini (${geminiResult.model})`, inputTokens, startTime, {
            provider: 'gemini', primary_provider: currentProvider, fallback_used: geminiResult.fallbackUsed,
            credential_fallback_used: geminiResult.credentialFallbackUsed,
          });
        }
      }
      if (this.groqApiKey) {
        const groqText = await this.executeGroqChat(messages);
        if (groqText) {
          return this.buildCompletionResult(groqText, `groq (${this.groqModel})`, inputTokens, startTime, { provider: 'groq', primary_provider: currentProvider, fallback_used: currentProvider !== 'groq' });
        }
      }
    }

    const fallbackModel = currentProvider === 'groq' ? this.groqModel : this.geminiModel;
    return this.buildFailureResult(fallbackModel, inputTokens, startTime, 'Toàn bộ Cloud AI Chat Providers (Groq, Gemini) đều không phản hồi');
  }

  @AiStage(args => args[2]?.use_verification_model ? 'LLM_VERIFICATION_MULTIMODAL' : 'LLM_MULTIMODAL', 'COMPLETION')
  async generateMultimodalCompletion<T = Record<string, unknown>>(
    parts: GeminiPart[],
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<AiCompletionResult<T>> {
    if (!currentRequestBudget()) return runWithRequestBudget(Date.now() + DEFAULT_MULTIMODAL_BUDGET_MS, () => this.generateMultimodalCompletion<T>(parts, systemPrompt, options));
    throwIfBudgetExpired();
    const startTime = Date.now();
    let inputTokens = 0;
    if (systemPrompt) inputTokens += this.estimateTokens(systemPrompt);
    for (const part of parts) {
      if (part.text) inputTokens += this.estimateTokens(part.text);
      if (part.inlineData) {
        inputTokens += Math.max(100, Math.round(part.inlineData.data.length / 100));
      }
    }

    const hasBinaryMedia = parts.some((part) => Boolean(part.inlineData));
    const geminiResult = await this.executeGeminiCascade(
      (target) => this.executeGeminiMultimodal(parts, systemPrompt, { ...options, model_override: target.model, api_key_override: target.apiKey, provider_timeout_ms: target.timeoutMs }),
      options, !hasBinaryMedia && Boolean(this.groqApiKey),
    );
    if (geminiResult) {
      return this.buildCompletionResult<T>(geminiResult.response, `gemini-multimodal (${geminiResult.model})`, inputTokens, startTime, {
        provider: 'gemini-multimodal',
        primary_provider: 'gemini-multimodal',
        fallback_used: geminiResult.fallbackUsed,
        credential_fallback_used: geminiResult.credentialFallbackUsed,
      });
    }

    if (!hasBinaryMedia && this.groqApiKey) {
      const textPrompt = parts.map((part) => part.text || '').filter(Boolean).join('\n\n').trim();
      if (textPrompt) {
        const groqText = await this.executeGroq(textPrompt, systemPrompt, options);
        if (groqText) {
          return this.buildCompletionResult<T>(groqText, `groq (${this.groqModel})`, inputTokens, startTime, {
            provider: 'groq',
            primary_provider: 'gemini-multimodal',
            fallback_used: true,
          });
        }
      }
    }

    return this.buildFailureResult<T>(
      options?.model_override || this.geminiModel,
      inputTokens,
      startTime,
      'Gemini Multimodal API không phản hồi hoặc gặp lỗi xử lý nội dung media',
    );
  }

  private resolveGeminiTargets(options?: AiExecutionOptions): Array<{ model: string; apiKey: string; label: string }> {
    if (options?.api_key_override) {
      return [{ model: options.model_override || this.geminiModel, apiKey: options.api_key_override, label: 'override' }];
    }
    const baseModel = options?.model_override || this.geminiModel;
    const verifyModel = options?.model_override || this.verificationGeminiModel || this.geminiModel;
    const candidates: Array<{ model: string; apiKey: string; label: string }> = [];

    if (options?.use_verification_model) {
      if (this.verificationGeminiApiKey) candidates.push({ model: verifyModel, apiKey: this.verificationGeminiApiKey, label: 'verification' });
      if (this.geminiApiKey && this.geminiApiKey !== this.verificationGeminiApiKey) {
        candidates.push({ model: baseModel, apiKey: this.geminiApiKey, label: 'primary-fallback' });
      }
    } else {
      if (this.geminiApiKey) candidates.push({ model: baseModel, apiKey: this.geminiApiKey, label: 'primary' });
      if (this.verificationGeminiApiKey && this.verificationGeminiApiKey !== this.geminiApiKey) {
        candidates.push({ model: baseModel, apiKey: this.verificationGeminiApiKey, label: 'verification-key-fallback' });
      }
      if (this.verificationGeminiModel && this.verificationGeminiModel !== baseModel) {
        const fallbackKey = this.verificationGeminiApiKey || this.geminiApiKey;
        if (fallbackKey) {
          candidates.push({ model: this.verificationGeminiModel, apiKey: fallbackKey, label: 'verification-model-fallback' });
        }
        if (this.geminiApiKey && fallbackKey !== this.geminiApiKey) {
          candidates.push({ model: this.verificationGeminiModel, apiKey: this.geminiApiKey, label: 'primary-model-fallback' });
        }
      }
    }
    return candidates;
  }

  private isGeminiCoolingDown(apiKey: string, model: string): boolean {
    const until = this.geminiCooldownUntil.get(`${apiKey}:${model}`);
    if (!until) return false;
    if (Date.now() >= until) {
      this.geminiCooldownUntil.delete(`${apiKey}:${model}`);
      return false;
    }
    return true;
  }

  private markGeminiCooldown(apiKey: string, model: string, status: number, label: string): void {
    if (status === 429 || status === 503 || status === 529) {
      const cooldownMs = status === 429 ? 20000 : 5000;
      this.geminiCooldownUntil.set(`${apiKey}:${model}`, Date.now() + cooldownMs);
      this.logger.warn(`Gemini [${label}] (${model}) hit HTTP ${status}; cooling down ${Math.round(cooldownMs / 1000)}s before retry.`);
    }
  }

  private attemptTimeout(remainingTargets: number): number {
    const remainingMs = (currentRequestBudget()?.deadlineAt ?? Date.now() + PROVIDER_HTTP_TIMEOUT_MS) - Date.now();
    return Math.max(1, Math.min(PROVIDER_HTTP_TIMEOUT_MS, Math.floor(remainingMs / Math.max(1, remainingTargets))));
  }

  private async executeGeminiCascade<R>(
    runner: (target: { model: string; apiKey: string; label: string; timeoutMs: number }) => Promise<{ response: R | null; status?: number }>,
    options?: AiExecutionOptions,
    reserveFallback = false,
  ): Promise<{ response: R; model: string; fallbackUsed: boolean; credentialFallbackUsed: boolean } | null> {
    const targets = this.resolveGeminiTargets(options);
    if (!targets.length) return null;

    const ready = targets.filter((t) => !this.isGeminiCoolingDown(t.apiKey, t.model));
    const ordered = ready.length > 0 ? ready : targets;
    let sawTransientError = false;
    let attemptsLeft = options?.max_provider_attempts ?? Infinity;

    for (const [index, target] of ordered.entries()) {
      if (attemptsLeft <= 0) break;
      attemptsLeft--;
      throwIfBudgetExpired();
      const outcome = await runner({ ...target, timeoutMs: this.attemptTimeout(ordered.length - index + Number(reserveFallback)) });
      if (outcome.response !== null) {
        // A different key on the same model must not lower grading confidence.
        return { response: outcome.response, model: target.model, fallbackUsed: target.model !== targets[0].model,
          credentialFallbackUsed: target.apiKey !== targets[0].apiKey };
      }
      if (outcome.status) {
        this.markGeminiCooldown(target.apiKey, target.model, outcome.status, target.label);
        if (outcome.status === 429 || outcome.status === 503 || outcome.status === 529) {
          sawTransientError = true;
        }
      }
    }

    if (sawTransientError && !reserveFallback && options?.retry_transient_errors !== false && attemptsLeft > 0) {
      const budget = currentRequestBudget();
      const remainingMs = budget ? budget.deadlineAt - Date.now() : 60000;
      if (remainingMs >= 12000) {
        const waitSignal = budgetSignal(2500);
        try {
          await budgetDelay(2500, waitSignal.signal);
        } catch {
          // budgetDelay rejected only if request budget expired; throwIfBudgetExpired below handles it.
        } finally {
          waitSignal.dispose();
        }
        for (const [index, target] of targets.entries()) {
          if (attemptsLeft <= 0) break;
          attemptsLeft--;
          throwIfBudgetExpired();
          const outcome = await runner({ ...target, timeoutMs: this.attemptTimeout(targets.length - index + Number(reserveFallback)) });
          if (outcome.response !== null) {
            return { response: outcome.response, model: target.model, fallbackUsed: target.model !== targets[0].model,
              credentialFallbackUsed: target.apiKey !== targets[0].apiKey };
          }
          if (outcome.status) {
            this.markGeminiCooldown(target.apiKey, target.model, outcome.status, target.label);
          }
        }
      }
    }

    return null;
  }

  private resolveGeminiTarget(options?: AiExecutionOptions): { model: string; apiKey: string } {
    const useVerify = Boolean(options?.use_verification_model);
    const model = options?.model_override || (useVerify && this.verificationGeminiModel ? this.verificationGeminiModel : this.geminiModel);
    const apiKey = options?.api_key_override || (useVerify && this.verificationGeminiApiKey ? this.verificationGeminiApiKey : this.geminiApiKey);
    return { model, apiKey };
  }

  private buildGeminiThinkingConfig(model: string, options?: AiExecutionOptions): Record<string, unknown> {
    if (!/^gemini-(2\.5|3(?:\.|-))/i.test(model)) return {};
    const defaultBudget = options?.use_verification_model
      ? 256
      : options?.response_schema
        ? 512
        : 256;
    const rawBudget = typeof options?.thinking_budget === 'number' ? options.thinking_budget : defaultBudget;
    // Gemini 3.x models use thinkingLevel (LOW caps thinking cleanly across 3.1/3.5; thinkingBudget is ignored on 3.1+ and can burn 5k+ tokens).
    if (/^gemini-3(?:\.|-)/i.test(model)) {
      return { thinkingConfig: { thinkingLevel: 'LOW' } };
    }
    const thinkingBudget = Math.max(0, Math.round(rawBudget));
    return { thinkingConfig: { thinkingBudget } };
  }

  private compactSchemaOutline(node: any, depth = 0): any {
    if (!node || typeof node !== 'object' || depth > 4) return 'any';
    if (Array.isArray(node.enum)) {
      if (node.enum.length <= 8) return node.enum.join('|');
      return node.enum.includes(null) ? 'string|null' : 'string';
    }
    const types = Array.isArray(node.type) ? node.type : [node.type];
    const primary = types.find((t: unknown) => t !== 'null') || types[0];
    if (primary === 'object' && node.properties && typeof node.properties === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(node.properties)) {
        out[key] = this.compactSchemaOutline(value, depth + 1);
      }
      return out;
    }
    if (primary === 'array' && node.items) {
      return [this.compactSchemaOutline(node.items, depth + 1)];
    }
    return types.filter(Boolean).join('|') || 'any';
  }

  private buildGroqSystemPrompt(systemPrompt?: string, schema?: Record<string, unknown>): string | undefined {
    if (!schema) return systemPrompt;
    let outline = '';
    try {
      outline = JSON.stringify(this.compactSchemaOutline(schema));
    } catch {
      return systemPrompt;
    }
    const contract =
      `STRICT JSON OUTPUT CONTRACT: Return ONLY one valid JSON object matching this exact key outline (include every listed key; do not omit required fields):\n${outline}`;
    return systemPrompt ? `${systemPrompt}\n\n${contract}` : contract;
  }

  private async executeGeminiMultimodal(
    parts: GeminiPart[],
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<{ response: string | ProviderTextResponse | null; status?: number }> {
    try {
      const { model, apiKey } = this.resolveGeminiTarget(options);
      if (!/^gemini-[a-z0-9.-]+$/.test(model)) throw new Error('Invalid Gemini model identifier');
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const payload: Record<string, unknown> = {
        contents: [{ parts }],
        generationConfig: {
          temperature: options?.temperature ?? 0.3,
          maxOutputTokens: options?.max_tokens ?? 2500,
          responseMimeType: 'application/json',
          ...(options?.response_schema ? { responseJsonSchema: options.response_schema } : {}),
          ...this.buildGeminiThinkingConfig(model, options),
        },
      };

      if (systemPrompt) {
        payload.systemInstruction = {
          parts: [{ text: systemPrompt }],
        };
      }

      const estimatedInputTokens =
        parts.reduce((sum, part) => sum + this.estimateTokens(part.text || '') + (part.inlineData ? Math.max(100, Math.ceil(part.inlineData.data.length / 100)) : 0), 0) +
        (systemPrompt ? this.estimateTokens(systemPrompt) : 0);

      const response = await this.providerFetch(
        geminiUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
        { provider: 'gemini', model, inputTokens: estimatedInputTokens, apiKey, timeoutMs: options?.provider_timeout_ms },
      );

      if (!response.ok) {
        const errText = await response.text();
        this.logger.warn(`Google Gemini Multimodal API returned status ${response.status}: ${errText}`);
        return { response: null, status: response.status };
      }

      const geminiData = (await response.json()) as GeminiGenerateResponse;
      const parsed = geminiTextResponse(geminiData);
      if (parsed.finish_reason === 'MAX_TOKENS') {
        this.logger.warn(`Google Gemini Multimodal API (${model}) truncated with MAX_TOKENS; falling back to next target.`);
        return { response: null };
      }
      return { response: parsed.text.trim() ? parsed : null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Google Gemini Multimodal API failed: ${msg}`);
      return { response: null };
    }
  }

  private async executeGemini(fullPrompt: string, options?: AiExecutionOptions, systemPrompt?: string, userPrompt?: string): Promise<{ response: string | ProviderTextResponse | null; status?: number }> {
    try {
      const { model, apiKey } = this.resolveGeminiTarget(options);
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const userText = options?.response_schema ? (userPrompt || fullPrompt) : fullPrompt;
      const sysText = options?.response_schema && systemPrompt ? systemPrompt : '';
      const estimatedInputTokens = this.estimateTokens(userText) + (sysText ? this.estimateTokens(sysText) : 0);
      const response = await this.providerFetch(
        geminiUrl,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: userText }] }],
            ...(sysText ? { systemInstruction: { parts: [{ text: sysText }] } } : {}),
            generationConfig: {
              temperature: options?.temperature ?? 0.7,
              maxOutputTokens: options?.max_tokens ?? 4096,
              ...(options?.response_schema ? { responseMimeType: 'application/json', responseJsonSchema: options.response_schema } : {}),
              ...this.buildGeminiThinkingConfig(model, options),
            },
          }),
        },
        { provider: 'gemini', model, inputTokens: estimatedInputTokens, apiKey, timeoutMs: options?.provider_timeout_ms },
      );

      if (!response.ok) {
        const errText = await response.text();
        this.logger.warn(`Google Gemini API returned status ${response.status}: ${errText}`);
        return { response: null, status: response.status };
      }

      const geminiData = (await response.json()) as GeminiGenerateResponse;
      const parsed = geminiTextResponse(geminiData);
      if (options?.response_schema && parsed.finish_reason === 'MAX_TOKENS') {
        this.logger.warn(`Google Gemini API (${model}) structured JSON truncated with MAX_TOKENS; falling back to next target.`);
        return { response: null };
      }
      return { response: parsed.text.trim() ? parsed : null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Google Gemini API failed: ${msg}`);
      return { response: null };
    }
  }

  private async executeGroq(
    prompt: string,
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<string | null> {
    try {
      const effectiveSystem = this.buildGroqSystemPrompt(systemPrompt, options?.response_schema);
      const supportsReasoningEffort = /(?:qwen3|deepseek-r1|gpt-oss)/i.test(this.groqModel);
      const messages = [
        ...(effectiveSystem ? [{ role: 'system', content: effectiveSystem }] : []),
        { role: 'user', content: prompt },
      ];
      const estimatedInputTokens = this.estimateTokens(prompt) + (effectiveSystem ? this.estimateTokens(effectiveSystem) : 0);
      const groqResponse = await this.providerFetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.groqApiKey}`,
          },
          body: JSON.stringify({
            model: this.groqModel,
            messages,
            temperature: options?.temperature ?? 0.7,
            max_tokens: Math.min(options?.max_tokens ?? 4096, 4096),
            ...(options?.response_schema ? { response_format: { type: 'json_object' } } : {}),
            ...(supportsReasoningEffort ? { reasoning_effort: options?.reasoning_effort ?? 'low' } : {}),
          }),
        },
        { provider: 'groq', model: this.groqModel, inputTokens: estimatedInputTokens, timeoutMs: options?.provider_timeout_ms },
      );

      if (!groqResponse.ok) {
        const errText = await groqResponse.text();
        this.logger.warn(`Groq API returned status ${groqResponse.status}: ${errText}`);
        return null;
      }

      const groqData = (await groqResponse.json()) as GroqChatResponse;
      return groqData.choices?.[0]?.message?.content ? groqData.choices[0].message.content : null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Groq API failed: ${msg}`);
      return null;
    }
  }

  private async executeGroqChat(messages: ChatMessagePayload[], timeoutMs?: number): Promise<string | null> {
    try {
      const estimatedInputTokens = messages.reduce((sum, m) => sum + this.estimateTokens(m.content || ''), 0);
      const groqResponse = await this.providerFetch(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.groqApiKey}`,
          },
          body: JSON.stringify({
            model: this.groqModel,
            messages,
            temperature: 0.7,
            max_tokens: 2048,
          }),
        },
        { provider: 'groq', model: this.groqModel, inputTokens: estimatedInputTokens, timeoutMs },
      );

      if (!groqResponse.ok) {
        const errText = await groqResponse.text();
        this.logger.warn(`Groq Chat API returned status ${groqResponse.status}: ${errText}`);
        return null;
      }

      const groqData = (await groqResponse.json()) as GroqChatResponse;
      return groqData.choices?.[0]?.message?.content ? groqData.choices[0].message.content : null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Groq Chat API failed: ${msg}`);
      return null;
    }
  }

  private async providerFetch(
    url: string,
    init: RequestInit,
    meta?: { provider: 'gemini' | 'groq'; model: string; inputTokens: number; apiKey?: string; timeoutMs?: number },
  ): Promise<Response> {
    let provider: 'gemini' | 'groq';
    let model: string;
    let inputTokens: number;
    if (meta) {
      provider = meta.provider;
      model = meta.model;
      inputTokens = meta.inputTokens;
    } else {
      provider = url.includes('generativelanguage.googleapis.com') ? 'gemini' : 'groq';
      const body = JSON.parse(String(init.body || '{}'));
      model = provider === 'gemini' ? /models\/([^:]+):/.exec(url)?.[1] || this.geminiModel : String(body.model);
      const parts = [...(body.contents || []).flatMap((c: any) => c.parts || []), ...(body.systemInstruction?.parts || [])];
      inputTokens = provider === 'gemini' ? parts.reduce((sum: number, part: any) => sum + this.estimateTokens(part.text || '') + (part.inlineData ? Math.max(100, Math.ceil(part.inlineData.data.length / 100)) : 0), 0) : this.estimateTokens(JSON.stringify(body.messages || []));
    }
    // Keep project-wide concurrency and RPM/TPM shared, but cool down only the
    // credential that failed so another configured key can actually be tried.
    const credentialScope = meta?.apiKey ? createHash('sha256').update(meta.apiKey).digest('hex') : undefined;
    const attemptDeadline = Date.now() + (meta?.timeoutMs ?? PROVIDER_HTTP_TIMEOUT_MS);
    const queued = budgetSignal(60000, init.signal || undefined, attemptDeadline);
    let permit: Awaited<ReturnType<AiProviderLimiterService['acquire']>> | undefined;
    try {
      permit = await measureAiStage('PROVIDER_QUEUE', async () => this.limiter?.acquire(provider, model, inputTokens, queued.signal, credentialScope), 'QUEUE');
      const admissionContext = currentRequestBudget();
      if (admissionContext) admissionContext.providerQueueWaitMs += permit?.waitMs || 0;
      throwIfBudgetExpired();
      if (queued.signal.aborted) throw new Error('REQUEST_BUDGET_EXHAUSTED');
      // Queue admission and provider execution have separate limits, both bounded by the request deadline.
      queued.dispose();
      const call = budgetSignal(PROVIDER_HTTP_TIMEOUT_MS, init.signal || undefined, attemptDeadline);
      try {
        const context = currentRequestBudget();
        if (context) context.providerAttempts++;
        const fetched = await measureAiStage('PROVIDER_HTTP', async () => {
          const raw = await fetch(url, { ...init, signal: call.signal });
          const text = await raw.text();
          return { status: raw.status, statusText: raw.statusText, headers: raw.headers, text };
        }, 'PROVIDER_HTTP', { model, provider });
        if ([429, 503, 529].includes(fetched.status)) {
          const retry = fetched.headers.get('retry-after');
          const defaultCooldownMs = fetched.status === 429 ? 20000 : 5000;
          const seconds = retry && /^\d+(\.\d+)?$/.test(retry) ? Number(retry) * 1000 : retry ? Date.parse(retry) - Date.now() : defaultCooldownMs;
          await this.limiter?.cooldown(provider, model, Math.max(1000, Math.min(300000, Number.isFinite(seconds) ? seconds : defaultCooldownMs)), credentialScope);
        }
        return new Response([204, 205, 304].includes(fetched.status) ? null : fetched.text, { status: fetched.status, statusText: fetched.statusText, headers: fetched.headers });
      } finally { call.dispose(); }
    } finally { queued.dispose(); await permit?.release().catch(() => this.logger.warn('Provider permit release deferred to lease expiry')); }
  }

  private parseJsonSafely<T>(text: string): T | null {
    if (!text) return null;
    const stripped = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
    const candidates: string[] = [];
    const fenceMatch = stripped.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (fenceMatch && fenceMatch[1]) candidates.push(fenceMatch[1].trim());
    candidates.push(stripped);
    const firstBrace = stripped.indexOf('{');
    const lastBrace = stripped.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      candidates.push(stripped.slice(firstBrace, lastBrace + 1));
    }
    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // Try next candidate
      }
    }
    return null;
  }

  private buildCompletionResult<T>(
    response: string | ProviderTextResponse,
    model: string,
    inputTokens: number,
    startTime: number,
    providerMeta?: { provider: string; primary_provider: string; fallback_used: boolean; credential_fallback_used?: boolean },
  ): AiCompletionResult<T> {
    const envelope = typeof response === 'string' ? null : response;
    const text = typeof response === 'string' ? response : response.text;
    const outputTokens = envelope?.usage?.output_tokens ?? this.estimateTokens(text);
    inputTokens = envelope?.usage?.input_tokens ?? inputTokens;
    const pricing = envelope ? estimateProviderCost(model.match(/\(([^)]+)\)/)?.[1] || model, inputTokens, outputTokens, envelope.usage?.cached_input_tokens || 0) : null;
    const truncated = envelope?.finish_reason === 'MAX_TOKENS' || envelope?.finish_reason === 'length';
    const processingTime = Date.now() - startTime;
    const json = this.parseJsonSafely<T>(text);

    this.logger.log(`⚡ [AI Execution] Provider/Model: [${model}] | Time: ${processingTime}ms | Tokens: ${inputTokens + outputTokens}`);

    return {
      text,
      json,
      model,
      ...(providerMeta || {}),
      tokens_used: envelope?.usage?.total_tokens ?? inputTokens + outputTokens,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_usd: pricing?.cost_usd ?? this.calculateCostUsd(inputTokens, outputTokens),
      processing_time_ms: processingTime,
      success: !truncated,
      ...(truncated ? { error: 'AI_OUTPUT_TRUNCATED' } : {}),
      metrics_estimated: !envelope?.usage,
      tokens_estimated: !envelope?.usage,
      cost_estimated: true,
      ...(envelope ? { finish_reason: envelope.finish_reason, provider_model_version: envelope.provider_model_version,
        cached_input_tokens: envelope.usage?.cached_input_tokens, thinking_tokens: envelope.usage?.thinking_tokens,
        pricing_source: pricing!.pricing_source, pricing_version: pricing!.pricing_version } : {}),
    };
  }

  private buildFailureResult<T>(
    model: string,
    inputTokens: number,
    startTime: number,
    errorMessage: string,
  ): AiCompletionResult<T> {
    const processingTime = Date.now() - startTime;
    return {
      text: '',
      model,
      tokens_used: inputTokens,
      input_tokens: inputTokens,
      output_tokens: 0,
      cost_usd: 0,
      processing_time_ms: processingTime,
      success: false,
      error: errorMessage,
    };
  }
}
