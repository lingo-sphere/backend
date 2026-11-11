import { IsIn, IsInt, IsObject, Matches, Min } from 'class-validator';
export class StartReadingSessionDto {
  @Matches(/^[a-f\d]{24}$/i) passage_id: string;
  @Matches(/^[a-zA-Z0-9_-]{8,100}$/) session_key: string;
  @IsIn(['QUICK', 'STANDARD', 'INTENSIVE']) time_mode: string;
}
export class SaveReadingDraftDto {
  @IsInt() @Min(0) expected_revision: number;
  @IsObject() answers: Record<string, string>;
}
