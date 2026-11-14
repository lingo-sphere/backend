import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SpeakingVocabularyQueryDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(40) turn_number: number;
  @IsString() @MaxLength(120) word: string;
}
export class SaveSpeakingVocabularyDto extends SpeakingVocabularyQueryDto {
  @IsString() @MaxLength(100) lexical_item_id: string;
  @IsInt() @Min(0) @Max(100) meaning_index: number;
  @IsOptional() @IsBoolean() confirm_word?: boolean;
}
