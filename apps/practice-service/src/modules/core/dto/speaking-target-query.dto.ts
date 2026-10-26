import { IsOptional, IsString, MaxLength } from 'class-validator';
export class SpeakingTargetQueryDto {
  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @IsOptional() @IsString() @MaxLength(2500) ids?: string;
}
