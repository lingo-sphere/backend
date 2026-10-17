/**
 * @file srs.module.ts
 * @description Module quản lý SRS - Spaced Repetition System
 * Practice Service V2
 */

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxModule } from '@libs/common/src';

import { SpacedRepetitionSchedule, SpacedRepetitionScheduleSchema } from './schemas/spaced-repetition-schedule.schema';

import { SrsService } from './services/srs.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SpacedRepetitionSchedule.name, schema: SpacedRepetitionScheduleSchema },
    ]),
    OutboxModule,
  ],
  providers: [SrsService],
  exports: [SrsService],
})
export class SrsModule {}
