import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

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

  constructor(private readonly configService: ConfigService) {
    dotenv.config({ path: path.resolve(process.cwd(), '.env') });
    this.baseUrl = this.configService.get<string>('ollama.baseUrl') || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.defaultModel = this.configService.get<string>('ollama.model') || process.env.OLLAMA_MODEL || 'gemma2:2b';
    this.geminiApiKey = this.configService.get<string>('gemini.apiKey') || process.env.GEMINI_API_KEY || 'AQ.Ab8RN6K3rXxdNMBjyKys5FaX0uT2378j06-v3D8rwfzZb1vj7A';
    this.geminiModel = this.configService.get<string>('gemini.model') || process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
    this.aiProvider = this.configService.get<string>('gemini.provider') || process.env.AI_PROVIDER || 'gemini';
    this.logger.log(`🤖 AI Engine Initialized: Provider [${this.aiProvider}] | Gemini Model [${this.geminiModel}]`);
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
    // Ước tính chi phí quy đổi: $0.0015 / 1k input, $0.002 / 1k output
    return (inputTokens * 0.0000015) + (outputTokens * 0.000002);
  }

  async generateCompletion<T = Record<string, unknown>>(
    prompt: string,
    systemPrompt?: string,
    modelName?: string,
    options?: { temperature?: number; max_tokens?: number },
  ): Promise<AiCompletionResult<T>> {
    const startTime = Date.now();
    const inputTokens = this.estimateTokens((systemPrompt || '') + prompt);
    const fullPrompt = systemPrompt ? `System: ${systemPrompt}\n\nUser: ${prompt}` : prompt;

    // 1. Ưu tiên sử dụng Google Gemini 1.5/2.5/3.6 Flash nếu có API Key
    if (this.geminiApiKey && this.aiProvider === 'gemini') {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`;
        const response = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [{ text: fullPrompt }],
              },
            ],
            generationConfig: {
              temperature: options?.temperature ?? 0.7,
              maxOutputTokens: options?.max_tokens ?? 1024,
            },
          }),
        });

        if (response.ok) {
          const geminiData: any = await response.json();
          const outputText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const outputTokens = this.estimateTokens(outputText);
          const processingTime = Date.now() - startTime;

          let parsedJson: T | null = null;
          try {
            const jsonMatch = outputText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, outputText];
            parsedJson = JSON.parse(jsonMatch[1] || outputText) as T;
          } catch {}

          return {
            text: outputText,
            json: parsedJson,
            model: `gemini (${this.geminiModel})`,
            tokens_used: inputTokens + outputTokens,
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cost_usd: 0,
            processing_time_ms: processingTime,
            success: true,
          };
        } else {
          this.logger.warn(`Google Gemini API returned status ${response.status}, falling back to Ollama.`);
        }
      } catch (geminiErr: any) {
        this.logger.warn(`Google Gemini API failed: ${geminiErr.message}, falling back to Ollama.`);
      }
    }

    // 2. Fallback to Local Ollama
    const model = modelName || this.defaultModel;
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

      const processingTime = Date.now() - startTime;

      if (!response.ok) {
        throw new Error(`Ollama error [${response.status}]: ${response.statusText}`);
      }

      const data = (await response.json()) as OllamaGenerateResponse;
      const outputText = data.response || '';
      const outputTokens = data.eval_count || this.estimateTokens(outputText);
      const totalTokens = (data.prompt_eval_count || inputTokens) + outputTokens;

      // Cố gắng parse JSON nếu output dạng JSON
      let parsedJson: T | null = null;
      try {
        const jsonMatch = outputText.match(/```(?:json)?\s*([\s\S]*?)\s*```/) || [null, outputText];
        parsedJson = JSON.parse(jsonMatch[1] || outputText) as T;
      } catch {}

      return {
        text: outputText,
        json: parsedJson,
        model,
        tokens_used: totalTokens,
        input_tokens: data.prompt_eval_count || inputTokens,
        output_tokens: outputTokens,
        cost_usd: this.calculateCostUsd(inputTokens, outputTokens),
        processing_time_ms: processingTime,
        success: true,
      };
    } catch (err: unknown) {
      const errorMessage = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`AI Completion Error: ${errorMessage}`);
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

  async generateChatResponse(
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
    modelName?: string,
  ): Promise<AiCompletionResult> {
    const startTime = Date.now();
    const model = modelName || this.defaultModel;
    const inputText = messages.map(m => m.content).join(' ');
    const inputTokens = this.estimateTokens(inputText);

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

      const processingTime = Date.now() - startTime;

      if (!response.ok) {
        throw new Error(`Ollama Chat error [${response.status}]: ${response.statusText}`);
      }

      const data = (await response.json()) as OllamaChatResponse;
      const outputText = data.message?.content || '';
      const outputTokens = data.eval_count || this.estimateTokens(outputText);
      const totalTokens = (data.prompt_eval_count || inputTokens) + outputTokens;

      return {
        text: outputText,
        model,
        tokens_used: totalTokens,
        input_tokens: data.prompt_eval_count || inputTokens,
        output_tokens: outputTokens,
        cost_usd: this.calculateCostUsd(inputTokens, outputTokens),
        processing_time_ms: processingTime,
        success: true,
      };
    } catch (err: unknown) {
      const errorMessage = (err as Error)?.message || 'Lỗi không xác định';
      this.logger.error(`AI Chat Error: ${errorMessage}`);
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
}
