import { Controller, Get } from '@nestjs/common';
import { PracticeServiceService } from '@apps/practice-service/src/practice-service.service';

@Controller()
export class PracticeServiceController {
  constructor(private readonly practiceServiceService: PracticeServiceService) {}

  @Get()
  getHello(): string {
    return this.practiceServiceService.getHello();
  }
}
