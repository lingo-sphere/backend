import { Controller, Get } from '@nestjs/common';
import { ExamServiceService } from '@apps/exam-service/src/exam-service.service';

@Controller()
export class ExamServiceController {
  constructor(private readonly examServiceService: ExamServiceService) {}

  @Get()
  getHello(): string {
    return this.examServiceService.getHello();
  }
}
