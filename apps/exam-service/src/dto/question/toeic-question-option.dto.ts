import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class ToeicQuestionOptionDto {
  @IsNotEmpty()
  @IsString()
  key: string;

  @IsNotEmpty()
  @IsString()
  text_en: string;

  @IsOptional()
  @IsString()
  text_vi?: string;
}
