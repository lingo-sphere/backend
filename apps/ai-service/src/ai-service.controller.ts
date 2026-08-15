import { Body, Controller, Get, Post } from '@nestjs/common';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';
import { GenerateAiDto } from '@apps/ai-service/src/dto/generate-ai.dto';

@Controller()
export class AiServiceController {
  constructor(private readonly aiServiceService: AiServiceService) {}

  @Get()
  getHello(): string {
    return this.aiServiceService.getHello();
  }

  @Post('generate')
  async generate(@Body() dto: GenerateAiDto) {
    return this.aiServiceService.generateText(dto.prompt);
  }
}
