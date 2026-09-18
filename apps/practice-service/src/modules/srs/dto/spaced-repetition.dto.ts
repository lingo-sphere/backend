/**
 * @file spaced-repetition.dto.ts
 * @description DTO thuật toán lặp lại ngắt quãng
 */

import { IsArray, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { SrsContentType } from '../../common/enums';

export class ClassificationSnapshotDto {
  @IsOptional() @IsString() domain?: string;
  @IsOptional() @IsString() content_type?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() grammar_knowledge_id?: string;
  @IsOptional() @IsString() phonetics_knowledge_id?: string;
  @IsOptional() @IsString() cefr_level?: string;
  @IsOptional() @IsString() source_type?: string;
  @IsOptional() @IsString() source_id?: string;
}

export class CreateSrsItemDto {
  @IsNotEmpty() @IsEnum(SrsContentType) content_type: string;
  @IsNotEmpty() @IsString() content_id: string;
  @IsOptional() @IsString() deck_id?: string;
  @IsOptional() @IsString() context_id?: string;
  @IsOptional() @IsArray() context_path?: string[];
  @IsOptional() @IsString() grammar_knowledge_id?: string;
  @IsOptional() @IsString() phonetics_knowledge_id?: string;
  @IsOptional() @IsString() vocabulary_id?: string;
  @IsOptional() @IsString() question_id?: string;
  @IsOptional() @IsString() mistake_id?: string;
  @IsOptional() @IsNumber() meaning_index?: number;
  @IsOptional() @ValidateNested() @Type(() => ClassificationSnapshotDto) classification_snapshot?: ClassificationSnapshotDto;
}

export class SubmitSrsReviewDto {
  @IsNotEmpty() @IsString() srs_id: string;
  @IsNotEmpty() @IsNumber() @Min(0) @Max(5) grade: number;
  @IsOptional() @IsString() review_type?: string;
  @IsOptional() @IsNumber() time_spent_seconds?: number;
}
