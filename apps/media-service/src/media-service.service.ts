import { Injectable } from '@nestjs/common';

@Injectable()
export class MediaServiceService {
  getHello(): string {
    return 'Media Service is running!';
  }
}
