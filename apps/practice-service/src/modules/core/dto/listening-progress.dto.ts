import { IsIn, IsInt, IsNumber, IsObject, Max, Min } from 'class-validator';

export class SaveListeningProgressDto {
  @IsInt() @Min(0) expected_revision: number;
  @IsObject() answers: Record<string, string>;
  @IsInt() @Min(0) @Max(500) current_index: number;
  @IsNumber() @Min(0) @Max(86400) elapsed_seconds: number;
  @IsNumber() @Min(0) @Max(86400) audio_position: number;
  @IsIn([0.5, 0.75, 1, 1.25, 1.5]) playback_speed: number;
}
