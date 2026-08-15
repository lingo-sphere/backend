import { Controller, Get } from '@nestjs/common';
import { VocabularyServiceService } from '@apps/vocabulary-service/src/vocabulary-service.service';

@Controller()
export class VocabularyServiceController {
  constructor(private readonly vocabularyServiceService: VocabularyServiceService) {}

  @Get()
  getHello(): string {
    return this.vocabularyServiceService.getHello();
  }
}
