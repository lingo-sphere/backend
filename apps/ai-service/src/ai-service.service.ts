import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AiServiceService {
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.getOrThrow<string>('ollama.baseUrl');
    this.model = this.configService.getOrThrow<string>('ollama.model');
  }

  getHello(): string {
    return 'AI Service is running!';
  }

  async generateText(prompt: string): Promise<{ model: string; response: string; success: boolean }> {
    try {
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
      return {
        model: this.model,
        response: `Error generating AI response: ${error.message}`,
        success: false,
      };
    }
  }
}
