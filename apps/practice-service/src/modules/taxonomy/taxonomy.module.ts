/**
 * @file taxonomy.module.ts
 * @description Module quản lý taxonomy: Context, Grammar, Phonetics
 * Practice Service V2
 */

import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RedisModule } from '@libs/common/src';

import { PracticeContext, PracticeContextSchema } from './schemas/practice-context.schema';
import { GrammarKnowledge, GrammarKnowledgeSchema } from './schemas/grammar-knowledge.schema';
import { PhoneticsKnowledge, PhoneticsKnowledgeSchema } from './schemas/phonetics-knowledge.schema';

import { ContextService } from './services/context.service';
import { ContextSeederService } from './services/context-seeder.service';

@Module({
  imports: [
    RedisModule,
    MongooseModule.forFeature([
      { name: PracticeContext.name, schema: PracticeContextSchema },
      { name: GrammarKnowledge.name, schema: GrammarKnowledgeSchema },
      { name: PhoneticsKnowledge.name, schema: PhoneticsKnowledgeSchema },
    ]),
  ],
  providers: [ContextService, ContextSeederService],
  exports: [ContextService, MongooseModule],
})
export class TaxonomyModule { }
