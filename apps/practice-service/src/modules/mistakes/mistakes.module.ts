/**
 * @file mistakes.module.ts
 * =============================================================================
 * MODULE - MISTAKES & SRS
 * =============================================================================
 *
 * ENGLISH:
 *   Module managing user mistakes and Spaced Repetition System (SRS).
 *   Integrates with PracticeItem for question references.
 *
 * VIETNAMESE:
 *   Module quản lý câu hỏi làm sai và hệ thống Spaced Repetition (SRS).
 *   Tích hợp với PracticeItem để tham chiếu câu hỏi.
 *
 * DATA FLOW:
 *   MistakesModule → UserPracticeProfileService (from CoreModule)
 *
 * MIGRATION:
 *   - PracticeQuestion ĐÃ ĐƯỢC THAY THẾ bởi PracticeItem
 *
 * =============================================================================
 */

import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserMistake, UserMistakeSchema } from './schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleSchema } from '../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeItem, PracticeItemSchema } from '../core/schemas/practice-item.schema';
import { GrammarKnowledge, GrammarKnowledgeSchema } from '../taxonomy/schemas/grammar-knowledge.schema';
import { PracticeContext, PracticeContextSchema } from '../taxonomy/schemas/practice-context.schema';
import { MistakeService } from './services/mistake.service';
import { CoreModule } from '../core/core.module';
import { OutboxModule } from '@libs/common/src';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserMistake.name, schema: UserMistakeSchema },
      { name: SpacedRepetitionSchedule.name, schema: SpacedRepetitionScheduleSchema },
      { name: PracticeItem.name, schema: PracticeItemSchema },
      { name: GrammarKnowledge.name, schema: GrammarKnowledgeSchema },
      { name: PracticeContext.name, schema: PracticeContextSchema },
    ]),
    forwardRef(() => CoreModule),
    OutboxModule,
  ],
  providers: [MistakeService],
  exports: [MistakeService],
})
export class MistakesModule {}
