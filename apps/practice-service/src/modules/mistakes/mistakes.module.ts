/**
 * @file mistakes.module.ts
 * @description Module quản lý mistakes - lưu câu sai từ Course Test
 * Practice Service V2
 */

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { UserMistake, UserMistakeSchema } from './schemas/user-mistake.schema';

import { MistakeService } from './services/mistake.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UserMistake.name, schema: UserMistakeSchema },
    ]),
  ],
  providers: [MistakeService],
  exports: [MistakeService],
})
export class MistakesModule {}
