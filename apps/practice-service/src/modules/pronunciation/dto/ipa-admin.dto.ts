import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { IPA_LEVELS, IPA_PRACTICE_TYPES } from '@libs/common/src/utils/ipa-admin.util';

export class IpaMinimalPairDto {
  @IsOptional() @IsString() @MaxLength(200) word_a?: string;
  @IsOptional() @IsString() @MaxLength(200) word_b?: string;
  @IsOptional() @IsString() @MaxLength(200) ipa_a?: string;
  @IsOptional() @IsString() @MaxLength(200) ipa_b?: string;
  @IsOptional() @IsString() @MaxLength(200) phoneme_contrast?: string;
  @IsOptional() @IsString() audio_a?: string;
  @IsOptional() @IsString() audio_b?: string;
}

/** Full editable document, not a partial patch: hidden fields cannot leak between exercise types. */
export class SaveIpaExerciseDto {
  @IsString() @IsNotEmpty() @MaxLength(300) title: string;
  @IsOptional() @IsString() @MaxLength(300) title_vi?: string;
  @IsIn(IPA_PRACTICE_TYPES) exercise_type: string;
  @IsOptional() @IsString() @MaxLength(5000) prompt_text?: string;
  @IsOptional() @IsString() @MaxLength(5000) prompt_text_vi?: string;
  @IsOptional() @IsString() @MaxLength(5000) instruction?: string;
  @IsOptional() @IsString() @MaxLength(5000) instruction_vi?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @ArrayUnique() target_phonemes?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @ArrayUnique() target_words?: string[];
  @IsOptional() @IsString() @MaxLength(300) target_ipa?: string;
  @IsOptional() @IsString() @MaxLength(300) target_ipa_uk?: string;
  @IsOptional() @IsString() audio_id?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(8) @IsString({ each: true }) @ArrayUnique() options?: string[];
  @IsOptional() @IsString() @MaxLength(300) correct_answer?: string;
  @IsOptional() @ValidateNested() @Type(() => IpaMinimalPairDto) minimal_pair?: IpaMinimalPairDto;
  @IsOptional() @IsString() context_id?: string;
  @IsIn(IPA_LEVELS) cefr_level: string;
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_level: string;
  @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status: string;
  @IsOptional() @IsInt() @Min(0) expected_revision?: number;
}
