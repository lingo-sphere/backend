import { Controller, Get } from '@nestjs/common';
import { AiServiceService } from '@apps/ai-service/src/ai-service.service';

@Controller()
export class AiServiceController {
  constructor(private readonly aiServiceService: AiServiceService) { }

  @Get()
  getHello(): string {
    return this.aiServiceService.getHello();
  }
}
