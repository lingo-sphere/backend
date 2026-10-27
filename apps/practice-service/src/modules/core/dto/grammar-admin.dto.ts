import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { IPA_LEVELS } from '@libs/common/src/utils/ipa-admin.util';
import { GrammarCategory } from '../../common/enums';
export const GRAMMAR_ADMIN_TYPES = ['MULTIPLE_CHOICE', 'FILL_BLANK', 'ORDERING'] as const;
export class GrammarExampleDto {
  @IsString() @MaxLength(5000) en = '';
  @IsString() @MaxLength(5000) vi = '';
  @IsBoolean() is_correct = true;
}
export class GrammarMistakeDto {
  @IsString() @MaxLength(5000) wrong = '';
  @IsString() @MaxLength(5000) correct = '';
  @IsString() @MaxLength(10000) explanation = '';
}
export class SaveGrammarTopicDto {
  @IsString() @Matches(/^[A-Z][A-Z0-9_]{0,99}$/) code: string;
  @IsString() @MaxLength(300) name_en: string;
  @IsString() @MaxLength(300) name_vi = '';
  @IsEnum(GrammarCategory) category: string;
  @IsString() parent_id = '';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['ACTIVE', 'INACTIVE']) status = 'INACTIVE';
  @IsString() @MaxLength(30000) description = '';
  @IsString() @MaxLength(30000) description_vi = '';
  @IsString() @MaxLength(10000) structure_pattern = '';
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => GrammarExampleDto) example_sentences: GrammarExampleDto[] = [];
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => GrammarMistakeDto) common_mistakes: GrammarMistakeDto[] = [];
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
export class GrammarOptionDto {
  @IsString() @MaxLength(10) key: string;
  @IsString() @MaxLength(5000) text = '';
  @IsOptional() @IsBoolean() is_correct?: boolean;
}
export class GrammarDataDto {
  @IsArray() @ArrayMaxSize(26) @ValidateNested({ each: true }) @Type(() => GrammarOptionDto) options: GrammarOptionDto[] = [];
  @IsString() @MaxLength(10000) correct_answer = '';
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(10000, { each: true }) alternative_answers: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(300, { each: true }) ordering_items: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsInt({ each: true }) @Min(0, { each: true }) correct_order: number[] = [];
  @IsString() @MaxLength(10000) explanation = '';
  @IsString() @MaxLength(10000) explanation_vi = '';
}
export class SaveGrammarQuestionDto {
  @IsIn(GRAMMAR_ADMIN_TYPES) question_type: string;
  @IsString() @MaxLength(100) exercise_type = '';
  @IsString() @MaxLength(10000) question_text_en = '';
  @IsString() @MaxLength(10000) question_text_vi = '';
  @IsOptional() @IsString() @MaxLength(10000) instruction_en = '';
  @IsOptional() @IsString() @MaxLength(10000) instruction_vi = '';
  @IsString() grammar_knowledge_id = '';
  @IsString() context_id = '';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level = 'MEDIUM';
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status = 'DRAFT';
  @IsString() media_id = '';
  @ValidateNested() @Type(() => GrammarDataDto) question_data: GrammarDataDto = new GrammarDataDto();
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
