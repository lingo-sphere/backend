import { IsIn, IsInt, Matches, Max, Min } from 'class-validator';
export class SpeakingSessionDto {
  @Matches(/^[a-f\d]{24}$/i) exercise_id: string;
  @Matches(/^[a-zA-Z0-9_-]{8,100}$/) recording_session_id: string;
  @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty_chosen: string;
}
export class SpeakingTakeDto {
  @Matches(/^[a-zA-Z0-9_-]{8,100}$/) recording_take_id: string;
  @IsInt() @Min(0) @Max(40) turn_number: number = 0;
}
