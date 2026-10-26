/**
 * @file pronunciation.module.ts
 * @description Module quản lý bài tập phát âm
 * Practice Service V2
 */

import { Module, forwardRef } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxModule } from '@libs/common/src';
import { CoreModule } from '../core/core.module';

import { PronunciationExercise, PronunciationExerciseSchema } from './schemas/pronunciation-exercise.schema';
import { PronunciationAttempt, PronunciationAttemptSchema } from './schemas/pronunciation-attempt.schema';

import { PronunciationPracticeService } from './services/pronunciation-practice.service';
import { IpaAdminService } from './services/ipa-admin.service';
import { IpaAdminController } from './ipa-admin.controller';
import { TaxonomyModule } from '../taxonomy/taxonomy.module';

@Module({
  imports: [
    TaxonomyModule,
    MongooseModule.forFeature([
      { name: PronunciationExercise.name, schema: PronunciationExerciseSchema },
      { name: PronunciationAttempt.name, schema: PronunciationAttemptSchema },
    ]),
    OutboxModule,
    forwardRef(() => CoreModule),
  ],
  controllers: [IpaAdminController],
  providers: [PronunciationPracticeService, IpaAdminService],
  exports: [PronunciationPracticeService],
})
export class PronunciationModule {}
