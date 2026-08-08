import { Injectable } from '@nestjs/common';

@Injectable()
export class DiscoveryServerService {
  getHello(): string {
    return 'Hello World!';
  }
}
