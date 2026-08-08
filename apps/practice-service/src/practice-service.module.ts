import { Module } from '@nestjs/common';
import { PracticeServiceController } from './practice-service.controller';
import { PracticeServiceService } from './practice-service.service';

@Module({
  imports: [],
  controllers: [PracticeServiceController],
  providers: [PracticeServiceService],
})
export class PracticeServiceModule {}
