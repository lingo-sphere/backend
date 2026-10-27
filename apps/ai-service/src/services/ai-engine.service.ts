/**
 * @file ai-engine.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-engine
 */

import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '@libs/common/src';
import { AiSetting, AiSettingDocument } from '@apps/ai-service/src/schemas/ai-setting.schema';
import { AiModel, AiModelDocument } from '@apps/ai-service/src/schemas/ai-model.schema';

export interface AiCompletionResult<T = Record<string, unknown>> {
  text: string;
  json?: T | null;
  model: string;
  tokens_used: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  processing_time_ms: number;
  success: boolean;
  error?: string;
}

export interface AiExecutionOptions {
  temperature?: number;
  max_tokens?: number;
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
  private readonly groqApiKey: string;
  private readonly groqModel: string;
  private aiProvider: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    @InjectModel(AiSetting.name) private readonly aiSettingModel: Model<AiSettingDocument>,
    @InjectModel(AiModel.name) private readonly aiModelModel: Model<AiModelDocument>,
  ) {
    this.geminiApiKey = this.configService.getOrThrow<string>('gemini.apiKey');
    this.geminiModel = this.configService.getOrThrow<string>('gemini.model');
    this.aiProvider = this.configService.getOrThrow<string>('gemini.provider');
    this.groqApiKey = this.configService.getOrThrow<string>('groq.apiKey');
    this.groqModel = this.configService.getOrThrow<string>('groq.model');
    this.logger.log(`🤖 2-Tier Cloud AI Engine Initialized: Default [${this.aiProvider}] | Groq [${this.groqModel}] | Gemini [${this.geminiModel}]`);
  }

  async onModuleInit(): Promise<void> {
    const active = await this.getActiveProvider();
    this.logger.log(`🤖 2-Tier Cloud AI Engine Active Provider: [${active}]`);
  }

  async getActiveProvider(): Promise<string> {
    try {
      const cached = await this.redisService.get<string>('ai:primary_provider');
      if (cached && (cached === 'gemini' || cached === 'groq')) {
        this.aiProvider = cached;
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
        await this.redisService.set('ai:primary_provider', setting.value, 86400).catch(() => {});
        return setting.value;
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Mongo error';
      this.logger.warn(`Failed to read primary provider from MongoDB: ${msg}`);
    }

    return this.aiProvider;
  }

  async setActiveProvider(
    provider: 'gemini' | 'groq',
    userId?: string,
  ): Promise<{ primary_provider: string; fallback_provider: string; updated_at: string }> {
    this.aiProvider = provider;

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
    const primary = await this.getActiveProvider();
    const fallback = primary === 'gemini' ? 'groq' : 'gemini';
    const setting = await this.aiSettingModel.findOne({ key: 'PRIMARY_AI_PROVIDER' }).lean();

    return {
      primary_provider: primary,
      fallback_provider: fallback,
      gemini_model: this.geminiModel,
      groq_model: this.groqModel,
      updated_at: setting?.updated_at,
      updated_by: setting?.updated_by,
    };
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

  async generateCompletion<T = Record<string, unknown>>(
    prompt: string,
    systemPrompt?: string,
    _modelName?: string,
    options?: AiExecutionOptions,
  ): Promise<AiCompletionResult<T>> {
    const startTime = Date.now();
    const systemPromptText = systemPrompt ? systemPrompt : '';
    const inputTokens = this.estimateTokens(systemPromptText + prompt);
    const fullPrompt = systemPrompt ? `System: ${systemPrompt}\n\nUser: ${prompt}` : prompt;
    const currentProvider = await this.getActiveProvider();

    if (currentProvider === 'groq' && this.groqApiKey) {
      const groqText = await this.executeGroq(prompt, systemPrompt, options);
      if (groqText) {
        return this.buildCompletionResult<T>(groqText, `groq (${this.groqModel})`, inputTokens, startTime);
      }
      if (this.geminiApiKey) {
        const geminiText = await this.executeGemini(fullPrompt, options);
        if (geminiText) {
          return this.buildCompletionResult<T>(geminiText, `gemini (${this.geminiModel})`, inputTokens, startTime);
        }
      }
    } else {
      if (this.geminiApiKey && currentProvider === 'gemini') {
        const geminiText = await this.executeGemini(fullPrompt, options);
        if (geminiText) {
          return this.buildCompletionResult<T>(geminiText, `gemini (${this.geminiModel})`, inputTokens, startTime);
        }
      }

      if (this.groqApiKey) {
        const groqText = await this.executeGroq(prompt, systemPrompt, options);
        if (groqText) {
          return this.buildCompletionResult<T>(groqText, `groq (${this.groqModel})`, inputTokens, startTime);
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
    const startTime = Date.now();
    const inputText = messages.map((m) => m.content).join(' ');
    const inputTokens = this.estimateTokens(inputText);
    const currentProvider = await this.getActiveProvider();

    if (currentProvider === 'groq' && this.groqApiKey) {
      const groqText = await this.executeGroqChat(messages);
      if (groqText) {
        return this.buildCompletionResult(groqText, `groq (${this.groqModel})`, inputTokens, startTime);
      }
      if (this.geminiApiKey) {
        const fullPrompt = messages.map((m) => `${m.role}: ${m.content}`).join('\n');
        const geminiText = await this.executeGemini(fullPrompt);
        if (geminiText) {
          return this.buildCompletionResult(geminiText, `gemini (${this.geminiModel})`, inputTokens, startTime);
        }
      }
    } else {
      if (this.geminiApiKey && currentProvider === 'gemini') {
        const fullPrompt = messages.map((m) => `${m.role}: ${m.content}`).join('\n');
        const geminiText = await this.executeGemini(fullPrompt);
        if (geminiText) {
          return this.buildCompletionResult(geminiText, `gemini (${this.geminiModel})`, inputTokens, startTime);
        }
      }
      if (this.groqApiKey) {
        const groqText = await this.executeGroqChat(messages);
        if (groqText) {
          return this.buildCompletionResult(groqText, `groq (${this.groqModel})`, inputTokens, startTime);
        }
      }
    }

    const fallbackModel = currentProvider === 'groq' ? this.groqModel : this.geminiModel;
    return this.buildFailureResult(fallbackModel, inputTokens, startTime, 'Toàn bộ Cloud AI Chat Providers (Groq, Gemini) đều không phản hồi');
  }

  async generateMultimodalCompletion<T = Record<string, unknown>>(
    parts: GeminiPart[],
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<AiCompletionResult<T>> {
    const startTime = Date.now();
    let inputTokens = 0;
    if (systemPrompt) inputTokens += this.estimateTokens(systemPrompt);
    for (const part of parts) {
      if (part.text) inputTokens += this.estimateTokens(part.text);
      if (part.inlineData) {
        inputTokens += Math.max(100, Math.round(part.inlineData.data.length / 100));
      }
    }

    if (this.geminiApiKey) {
      const geminiText = await this.executeGeminiMultimodal(parts, systemPrompt, options);
      if (geminiText) {
        return this.buildCompletionResult<T>(geminiText, `gemini-multimodal (${this.geminiModel})`, inputTokens, startTime);
      }
    }

    return this.buildFailureResult<T>(
      this.geminiModel,
      inputTokens,
      startTime,
      'Gemini Multimodal API không phản hồi hoặc gặp lỗi xử lý âm thanh',
    );
  }

  private async executeGeminiMultimodal(
    parts: GeminiPart[],
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<string | null> {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;
      const payload: Record<string, unknown> = {
        contents: [{ parts }],
        generationConfig: {
          temperature: options?.temperature ?? 0.3,
          maxOutputTokens: options?.max_tokens ?? 2500,
          responseMimeType: 'application/json',
        },
      };

      if (systemPrompt) {
        payload.systemInstruction = {
          parts: [{ text: systemPrompt }],
        };
      }

      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45000),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.logger.warn(`Google Gemini Multimodal API returned status ${response.status}: ${errText}`);
        return null;
      }

      const geminiData = (await response.json()) as GeminiGenerateResponse;
      return geminiData.candidates?.[0]?.content?.parts?.[0]?.text ? geminiData.candidates[0].content.parts[0].text : null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Google Gemini Multimodal API failed: ${msg}`);
      return null;
    }
  }

  private async executeGemini(fullPrompt: string, options?: AiExecutionOptions): Promise<string | null> {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: fullPrompt }] }],
          generationConfig: {
            temperature: options?.temperature ?? 0.7,
            maxOutputTokens: options?.max_tokens ?? 1024,
          },
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.logger.warn(`Google Gemini API returned status ${response.status}: ${errText}`);
        return null;
      }

      const geminiData = (await response.json()) as GeminiGenerateResponse;
      return geminiData.candidates?.[0]?.content?.parts?.[0]?.text ? geminiData.candidates[0].content.parts[0].text : null;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Google Gemini API failed: ${msg}`);
      return null;
    }
  }

  private async executeGroq(
    prompt: string,
    systemPrompt?: string,
    options?: AiExecutionOptions,
  ): Promise<string | null> {
    try {
      const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.groqApiKey}`,
        },
        body: JSON.stringify({
          model: this.groqModel,
          messages: [
            ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
            { role: 'user', content: prompt },
          ],
          temperature: options?.temperature ?? 0.7,
          max_tokens: options?.max_tokens ?? 1024,
        }),
      });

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

  private async executeGroqChat(messages: ChatMessagePayload[]): Promise<string | null> {
    try {
      const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.groqApiKey}`,
        },
        body: JSON.stringify({
          model: this.groqModel,
          messages,
          temperature: 0.7,
          max_tokens: 1024,
        }),
      });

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

  private parseJsonSafely<T>(text: string): T | null {
    try {
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      if (jsonMatch && jsonMatch[1]) {
        return JSON.parse(jsonMatch[1]) as T;
      }
      return JSON.parse(text) as T;
    } catch {
      return null;
    }
  }

  private buildCompletionResult<T>(
    text: string,
    model: string,
    inputTokens: number,
    startTime: number,
  ): AiCompletionResult<T> {
    const outputTokens = this.estimateTokens(text);
    const processingTime = Date.now() - startTime;
    const json = this.parseJsonSafely<T>(text);

    this.logger.log(`⚡ [AI Execution] Provider/Model: [${model}] | Time: ${processingTime}ms | Tokens: ${inputTokens + outputTokens}`);

    return {
      text,
      json,
      model,
      tokens_used: inputTokens + outputTokens,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_usd: this.calculateCostUsd(inputTokens, outputTokens),
      processing_time_ms: processingTime,
      success: true,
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
