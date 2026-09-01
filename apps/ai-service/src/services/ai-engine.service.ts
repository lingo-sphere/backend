/**
 * @file ai-engine.service.ts
 * @description Service xử lý các logic nghiệp vụ chính cho dịch vụ ai-engine
 */

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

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

@Injectable()
export class AiEngineService {
  private readonly logger = new Logger(AiEngineService.name);
  private readonly geminiApiKey: string | undefined;
  private readonly geminiModel: string;
  private readonly aiProvider: string;
  private readonly groqApiKey: string | undefined;
  private readonly groqModel: string;

  constructor(private readonly configService: ConfigService) {
    this.geminiApiKey = this.configService.get<string>('gemini.apiKey');
    this.geminiModel = this.configService.getOrThrow<string>('gemini.model');
    this.aiProvider = this.configService.getOrThrow<string>('gemini.provider');
    this.groqApiKey = this.configService.get<string>('groq.apiKey');
    this.groqModel = this.configService.getOrThrow<string>('groq.model');
    this.logger.log(`🤖 2-Tier Cloud AI Engine Initialized: Provider [${this.aiProvider}] | Groq [${this.groqModel}] | Gemini [${this.geminiModel}]`);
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

    if (this.aiProvider === 'groq' && this.groqApiKey) {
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
      if (this.geminiApiKey && this.aiProvider === 'gemini') {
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

    const fallbackModel = this.aiProvider === 'groq' ? this.groqModel : this.geminiModel;
    return this.buildFailureResult<T>(fallbackModel, inputTokens, startTime, 'Toàn bộ Cloud AI Providers (Groq, Gemini) đều không phản hồi');
  }

  async generateChatResponse(
    messages: ChatMessagePayload[],
    _modelName?: string,
  ): Promise<AiCompletionResult> {
    const startTime = Date.now();
    const inputText = messages.map((m) => m.content).join(' ');
    const inputTokens = this.estimateTokens(inputText);

    if (this.aiProvider === 'groq' && this.groqApiKey) {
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
      if (this.geminiApiKey && this.aiProvider === 'gemini') {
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

    const fallbackModel = this.aiProvider === 'groq' ? this.groqModel : this.geminiModel;
    return this.buildFailureResult(fallbackModel, inputTokens, startTime, 'Toàn bộ Cloud AI Chat Providers (Groq, Gemini) đều không phản hồi');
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
