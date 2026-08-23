import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { SrsContentType } from '@apps/practice-service/src/schemas/spaced-repetition-schedule.schema';

export class CreateSrsItemDto {
  @IsNotEmpty()
  @IsEnum(SrsContentType)
  content_type: string; // VOCABULARY, GRAMMAR, IPA

  @IsNotEmpty()
  @IsString()
  content_id: string; // lexical_item_id, grammar_point_id, ipa_symbol_id

  @IsOptional()
  @IsString()
  deck_id?: string;

  @IsOptional()
  meaning_index?: number;
}

export class SubmitSrsReviewDto {
  @IsNotEmpty()
  @IsString()
  srs_id: string;

  @IsNotEmpty()
  @IsNumber()
  @Min(0)
  @Max(5)
  grade: number; // 0-5 (0: Blackout, 1: Wrong, 2: Hard, 3: Good, 4: Easy, 5: Perfect) theo thuật toán SM-2
}
