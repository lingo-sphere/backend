import { normalizeWritingRubric } from '@libs/common/src/utils/writing-rubric.util';
import { Type, Transform, plainToInstance } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { IPA_LEVELS } from '@libs/common/src/utils/ipa-admin.util';
export const WRITING_ADMIN_TYPES = ['DESCRIBE_PICTURE', 'WRITE_EMAIL', 'EXPRESS_OPINION', 'SENTENCE_COMPLETION'] as const;
export class WritingRubricDto {
  @IsNumber() @Min(0) @Max(100) naturalness = 0;
  @IsNumber() @Min(0) @Max(100) register = 0;
  @IsNumber() @Min(0) @Max(100) task_achievement = 0;
  @IsNumber() @Min(0) @Max(100) vocabulary = 0;
  @IsNumber() @Min(0) @Max(100) grammar = 0;
  @IsNumber() @Min(0) @Max(100) coherence_cohesion = 0;
}
export class SaveWritingAdminDto {
  @IsIn(['PRACTICAL', 'TOEIC']) grading_standard: 'PRACTICAL' | 'TOEIC' = 'PRACTICAL';
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(2000, { each: true }) task_requirements: string[] = [];
  @IsString() @MaxLength(6000) image_description = '';
  @IsString() @MaxLength(300) title: string;
  @IsIn(WRITING_ADMIN_TYPES) exercise_type: string;
  @IsString() @MaxLength(300) title_vi = '';
  @IsString() @MaxLength(20000) description = '';
  @IsString() @MaxLength(20000) description_vi = '';
  @IsString() @MaxLength(20000) context_id = '';
  @IsString() @MaxLength(20000) grammar_knowledge_id = '';
  @IsString() @MaxLength(20000) instruction_en = '';
  @IsString() @MaxLength(20000) instruction_vi = '';
  @IsString() @MaxLength(20000) prompt_text = '';
  @IsString() @MaxLength(20000) prompt_text_vi = '';
  @IsString() @MaxLength(20000) prompt_image_id = '';
  @IsString() @MaxLength(20000) source_text = '';
  @IsString() @MaxLength(20000) source_text_vi = '';
  @IsString() @MaxLength(20000) word_pool_instruction = '';
  @IsString() @MaxLength(20000) reference_answer = '';
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(20000, { each: true }) word_pool: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(20000, { each: true }) alternative_answers: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(20000, { each: true }) keywords: string[] = [];
  @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(20000, { each: true }) target_grammar_structures: string[] = [];
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status = 'DRAFT';
  @IsIn(IPA_LEVELS) cefr_level = 'B1';
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level = 'MEDIUM';
  @IsInt() @Min(0) @Max(10000) min_words = 0;
  @IsInt() @Min(0) @Max(10000) max_words = 0;
  @Transform(({ obj }) => plainToInstance(WritingRubricDto, normalizeWritingRubric(obj.rubric, obj.exercise_type).rubric))
  @ValidateNested() @Type(() => WritingRubricDto) rubric: WritingRubricDto = new WritingRubricDto();
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
