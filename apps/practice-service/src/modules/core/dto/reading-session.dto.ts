import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, Matches, Max, Min } from 'class-validator';
export class ReadingHistoryQueryDto {
  @IsOptional() @Matches(/^[a-f\d]{24}$/i) passage_id?: string;
  @IsOptional() @IsIn(['PART_6', 'PART_7', 'REAL_WORLD_TASK', 'INFO_MATCHING']) reading_type?: string;
  @IsOptional() @IsIn(['recent', 'highest', 'lowest']) sort?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page?: number;
  @IsOptional() @IsIn(['true', 'false']) paginated?: string;
}
export class StartReadingSessionDto {
  @Matches(/^[a-f\d]{24}$/i) passage_id: string;
  @Matches(/^[a-zA-Z0-9_-]{8,100}$/) session_key: string;
  // Legacy clients may still send a preset; all Reading sessions are untimed.
  @IsOptional() @IsIn(['UNTIMED', 'QUICK', 'STANDARD', 'INTENSIVE']) time_mode: string = 'UNTIMED';
}
export class SaveReadingDraftDto {
  @IsInt() @Min(0) expected_revision: number;
  @IsObject() answers: Record<string, string>;
}
