import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class TranslateTextDto {
  @IsNotEmpty({ message: 'source_text không được để trống' })
  @IsString()
  source_text: string;

  @IsOptional()
  @IsString()
  source_language?: string; // 'en' default

  @IsOptional()
  @IsString()
  target_language?: string; // 'vi' default

  @IsOptional()
  @IsString()
  requested_tone?: string; // FORMAL, CASUAL, BUSINESS, ACADEMIC

  @IsOptional()
  @IsBoolean()
  explain_context?: boolean;
}
