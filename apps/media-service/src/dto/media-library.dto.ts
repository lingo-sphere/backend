import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class MediaLibraryDto {
  @IsOptional() @IsIn(['IMAGE', 'AUDIO', 'VIDEO']) kind?: string;
  @IsOptional() @IsString() @MaxLength(150) search?: string;
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 12;
}
