import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AiServiceService {
  private readonly logger = new Logger(AiServiceService.name);
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.get<string>('ollama.baseUrl') || 'http://localhost:11434';
    this.model = this.configService.get<string>('ollama.model') || 'gemma2:2b';
  }

  getHello(): string {
    return 'AI Service is running!';
  }

  async generateText(prompt: string): Promise<{ model: string; response: string; success: boolean }> {
    try {
      this.logger.log(`Sending prompt to Ollama model [${this.model}] at ${this.baseUrl}...`);
      const res = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt,
          stream: false,
        }),
      });

      if (!res.ok) {
        throw new Error(`Ollama returned status ${res.status}: ${res.statusText}`);
      }

      const data: any = await res.json();
      return {
        model: this.model,
        response: data.response,
        success: true,
      };
    } catch (error: any) {
      this.logger.error(`Ollama AI generation failed: ${error.message}`);
      return {
        model: this.model,
        response: `Error generating AI response: ${error.message}`,
        success: false,
      };
    }
  }
}
