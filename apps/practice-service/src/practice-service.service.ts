import { Injectable } from '@nestjs/common';

@Injectable()
export class PracticeServiceService {
  getHello(): string {
    return 'Hello World!';
  }
}
