/**
 * @file remedial.module.ts
 * =============================================================================
 * MODULE - REMEDIAL PRACTICE
 * =============================================================================
 *
 * ENGLISH:
 *   Module for remedial practice functionality.
 *   Handles question selection, session management, and answer grading.
 *
 * VIETNAMESE:
 *   Module cho chức năng remedial practice.
 *   Xử lý chọn câu hỏi, quản lý session, và chấm điểm.
 *
 * DATA FLOW:
 *   RemedialService → UserPracticeProfileService (from CoreModule)
 *
 * =============================================================================
 */

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RemedialController } from './remedial.controller';
import { RemedialService } from './services/remedial.service';
import { PracticeItem, PracticeItemSchema } from '../core/schemas/practice-item.schema';
import { PracticeSession, PracticeSessionSchema } from '../core/schemas/practice-session.schema';
import { PracticeAttempt, PracticeAttemptSchema } from '../core/schemas/practice-attempt.schema';
import { UserMistake, UserMistakeSchema } from '../mistakes/schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleSchema } from '../srs/schemas/spaced-repetition-schedule.schema';
import { CoreModule } from '../core/core.module';
import { OutboxModule } from '@libs/common/src';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PracticeItem.name, schema: PracticeItemSchema },
      { name: PracticeSession.name, schema: PracticeSessionSchema },
      { name: PracticeAttempt.name, schema: PracticeAttemptSchema },
      { name: UserMistake.name, schema: UserMistakeSchema },
      { name: SpacedRepetitionSchedule.name, schema: SpacedRepetitionScheduleSchema },
    ]),
    CoreModule,  // Import to access UserPracticeProfileService
    OutboxModule,
  ],
  controllers: [RemedialController],
  providers: [RemedialService],
  exports: [RemedialService],
})
export class RemedialModule {}
