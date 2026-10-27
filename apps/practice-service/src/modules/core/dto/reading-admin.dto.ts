import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, IsUrl, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { IPA_LEVELS } from '@libs/common/src/utils/ipa-admin.util';
export const READING_ADMIN_TYPES = ['PART_6', 'PART_7', 'REAL_WORLD_TASK', 'INFO_MATCHING'] as const;
export class ReadingOptionDto {
  @IsString() @MaxLength(10) key: string;
  @IsString() @MaxLength(5000) text = '';
  @IsOptional() @IsBoolean() is_correct?: boolean;
}
export class ReadingQuestionDataDto {
  @IsArray() @ArrayMaxSize(26) @ValidateNested({ each: true }) @Type(() => ReadingOptionDto) options: ReadingOptionDto[] = [];
  @IsString() @MaxLength(10) correct_answer = '';
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) alternative_answers: string[] = [];
  @IsString() @MaxLength(10000) explanation = '';
  @IsString() @MaxLength(10000) explanation_vi = '';
}
export class ReadingQuestionAdminDto {
  @IsOptional() @IsString() _id?: string;
  @IsIn(['MULTIPLE_CHOICE']) question_type = 'MULTIPLE_CHOICE';
  @IsString() @MaxLength(100) exercise_type = 'MAIN_IDEA';
  @IsInt() @Min(1) @Max(100) question_number: number;
  @IsString() @MaxLength(10000) question_text_en = '';
  @IsString() @MaxLength(10000) question_text_vi = '';
  @IsString() @MaxLength(10000) instruction_en = '';
  @IsString() @MaxLength(10000) instruction_vi = '';
  @IsString() grammar_knowledge_id = '';
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) vocabulary_ids: string[] = [];
  @IsOptional() @IsInt() @Min(0) @Max(100000) line_start?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) line_end?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000) paragraph_index?: number;
  @ValidateNested() @Type(() => ReadingQuestionDataDto) question_data: ReadingQuestionDataDto = new ReadingQuestionDataDto();
}
export class ReadingRequirementDto {
  @IsString() @MaxLength(100) id = '';
  @IsString() @MaxLength(3000) label = '';
  @IsOptional() @IsBoolean() fulfilled?: boolean;
}
export class ReadingDataCardDto {
  @IsString() @MaxLength(100) id = '';
  @IsString() @MaxLength(1000) title = '';
  @IsString() @MaxLength(1000) subtitle = '';
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) tags: string[] = [];
  @IsObject() details: Record<string, string> = {};
}
export class ReadingParagraphDto {
  @IsString() @MaxLength(10) key = '';
  @IsString() @MaxLength(1000) title = '';
  @IsString() @MaxLength(30000) text = '';
}
export class ReadingMetadataDto {
  @IsString() @MaxLength(1000) scenario_title = '';
  @IsString() @MaxLength(30000) scenario_description = '';
  @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ReadingRequirementDto) requirements: ReadingRequirementDto[] = [];
  @IsArray() @ArrayMaxSize(26) @ValidateNested({ each: true }) @Type(() => ReadingDataCardDto) data_cards: ReadingDataCardDto[] = [];
  @IsArray() @ArrayMaxSize(26) @ValidateNested({ each: true }) @Type(() => ReadingParagraphDto) info_paragraphs: ReadingParagraphDto[] = [];
}
export class SaveReadingAdminDto {
  @IsString() @MaxLength(300) title: string;
  @IsString() @MaxLength(300) title_vi = '';
  @IsIn(READING_ADMIN_TYPES) reading_type: string;
  @IsString() @MaxLength(100000) content = '';
  @IsString() @MaxLength(10000) content_summary = '';
  @IsString() @MaxLength(1000) source = '';
  @ValidateIf((_o, value) => Boolean(value)) @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(2000) source_url = '';
  @IsString() @MaxLength(300) author = '';
  @ValidateIf((_o, value) => Boolean(value)) @IsDateString() published_date = '';
  @IsString() context_id = '';
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status = 'DRAFT';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level = 'MEDIUM';
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(200, { each: true }) tags: string[] = [];
  @IsString() media_id = '';
  @IsIn(['', 'IMAGE', 'VIDEO']) media_type = '';
  @ValidateNested() @Type(() => ReadingMetadataDto) passage_metadata: ReadingMetadataDto = new ReadingMetadataDto();
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ReadingQuestionAdminDto) questions: ReadingQuestionAdminDto[] = [];
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
