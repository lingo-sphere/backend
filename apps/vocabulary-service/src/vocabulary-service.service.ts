import { Injectable } from '@nestjs/common';

@Injectable()
export class VocabularyServiceService {
  getHello(): string {
    return 'Vocabulary Service is running!';
  }
}
