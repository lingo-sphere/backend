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

export interface OllamaGenerateResponse {
  response?: string;
  eval_count?: number;
  prompt_eval_count?: number;
}

export interface OllamaChatResponse {
  message?: {
    role: string;
    content: string;
  };
  eval_count?: number;
  prompt_eval_count?: number;
}

@Injectable()
export class AiEngineService {
  private readonly logger = new Logger(AiEngineService.name);
  private readonly baseUrl: string;
  private readonly defaultModel: string;
  private readonly geminiApiKey: string | undefined;
  private readonly geminiModel: string;
  private readonly aiProvider: string;
  private readonly groqApiKey: string | undefined;
  private readonly groqModel: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.getOrThrow<string>('ollama.baseUrl');
    this.defaultModel = this.configService.getOrThrow<string>('ollama.model');
    this.geminiApiKey = this.configService.get<string>('gemini.apiKey');
    this.geminiModel = this.configService.getOrThrow<string>('gemini.model');
    this.aiProvider = this.configService.getOrThrow<string>('gemini.provider');
    this.groqApiKey = this.configService.get<string>('groq.apiKey');
    this.groqModel = this.configService.getOrThrow<string>('groq.model');
    this.logger.log(`🤖 AI Engine Initialized: Provider [${this.aiProvider}] | Gemini [${this.geminiModel}] | Groq [${this.groqModel}]`);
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
    modelName?: string,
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

    const targetModel = modelName ? modelName : this.defaultModel;
    const ollamaText = await this.executeOllama(fullPrompt, targetModel, options);
    if (ollamaText) {
      return this.buildCompletionResult<T>(ollamaText, targetModel, inputTokens, startTime);
    }

    return this.buildFailureResult<T>(targetModel, inputTokens, startTime, 'Toàn bộ AI Providers (Gemini, Groq, Ollama) đều không phản hồi');
  }

  async generateChatResponse(
    messages: ChatMessagePayload[],
    modelName?: string,
  ): Promise<AiCompletionResult> {
    const startTime = Date.now();
    const inputText = messages.map((m) => m.content).join(' ');
    const inputTokens = this.estimateTokens(inputText);

    if (this.groqApiKey) {
      const groqText = await this.executeGroqChat(messages);
      if (groqText) {
        return this.buildCompletionResult(groqText, `groq (${this.groqModel})`, inputTokens, startTime);
      }
    }

    const targetModel = modelName ? modelName : this.defaultModel;
    const ollamaText = await this.executeOllamaChat(messages, targetModel);
    if (ollamaText) {
      return this.buildCompletionResult(ollamaText, targetModel, inputTokens, startTime);
    }

    return this.buildFailureResult(targetModel, inputTokens, startTime, 'Toàn bộ AI Chat Providers đều không phản hồi');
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
        this.logger.warn(`Google Gemini API returned status ${response.status}, falling back to Groq / Ollama.`);
        return null;
      }

      const geminiData = (await response.json()) as GeminiGenerateResponse;
      return geminiData.candidates?.[0]?.content?.parts?.[0]?.text;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Google Gemini API failed: ${msg}, falling back to Groq / Ollama.`);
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
      return groqData.choices?.[0]?.message?.content;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.warn(`Groq API failed: ${msg}, falling back to Ollama.`);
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

      if (!groqResponse.ok) return null;

      const groqData = (await groqResponse.json()) as GroqChatResponse;
      return groqData.choices?.[0]?.message?.content;
    } catch {
      return null;
    }
  }

  private async executeOllama(
    fullPrompt: string,
    model: string,
    options?: AiExecutionOptions,
  ): Promise<string | null> {
    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          prompt: fullPrompt,
          stream: false,
          options: {
            temperature: options?.temperature ?? 0.7,
            num_predict: options?.max_tokens ?? 512,
            num_ctx: 1024,
          },
        }),
      });

      if (!response.ok) return null;

      const data = (await response.json()) as OllamaGenerateResponse;
      return data.response;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Ollama Error: ${msg}`);
      return null;
    }
  }

  private async executeOllamaChat(
    messages: ChatMessagePayload[],
    model: string,
  ): Promise<string | null> {
    try {
      const response = await fetch(`${this.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
        }),
      });

      if (!response.ok) return null;

      const data = (await response.json()) as OllamaChatResponse;
      return data.message?.content;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Ollama Chat Error: ${msg}`);
      return null;
    }
  }

  private parseJsonSafely<T>(text: string): T | null {
    try {
      const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
      return JSON.parse(jsonMatch[1]) as T;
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
