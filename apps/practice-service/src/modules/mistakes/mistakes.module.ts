// Module quản lý câu hỏi làm sai và tích hợp SRS trong practice-service
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserMistake, UserMistakeSchema } from './schemas/user-mistake.schema';
import { SpacedRepetitionSchedule, SpacedRepetitionScheduleSchema } from '../srs/schemas/spaced-repetition-schedule.schema';
import { PracticeQuestion, PracticeQuestionSchema } from '../core/schemas/practice-question.schema';
import { MistakeService } from './services/mistake.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserMistake.name, schema: UserMistakeSchema },
      { name: SpacedRepetitionSchedule.name, schema: SpacedRepetitionScheduleSchema },
      { name: PracticeQuestion.name, schema: PracticeQuestionSchema },
    ]),
  ],
  providers: [MistakeService],
  exports: [MistakeService],
})
export class MistakesModule {}
