// DTO xác thực dữ liệu khi nhập và phân tích đề thi TOEIC bằng trí tuệ nhân tạo.

import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export class AiExtractKeysDto {
  @IsNotEmpty({ message: 'Ảnh bảng đáp án Listening không được để trống' })
  @IsString()
  key_lc_base64: string;

  @IsNotEmpty({ message: 'Ảnh bảng đáp án Reading không được để trống' })
  @IsString()
  key_rc_base64: string;
}

export class AiImportExamDto {
  @IsNotEmpty({ message: 'Tiêu đề đề thi không được để trống' })
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsString()
  exam_series?: string;

  @IsOptional()
  @IsNumber()
  release_year?: number;

  @IsOptional()
  @IsNumber()
  duration_minutes?: number;

  @IsOptional()
  @IsString()
  audio_url?: string;

  @IsOptional()
  @IsString()
  audio_base64?: string;

  @IsOptional()
  @IsString()
  audio_filename?: string;

  @IsOptional()
  @IsArray()
  questions?: Array<Record<string, unknown>>;

  @IsOptional()
  @IsBoolean()
  is_published?: boolean;

  @IsOptional()
  @IsString()
  key_lc_base64?: string;

  @IsOptional()
  @IsString()
  key_rc_base64?: string;

  @IsOptional()
  @IsString()
  lc_pdf_base64?: string;

  @IsOptional()
  @IsString()
  rc_pdf_base64?: string;

  @IsOptional()
  @IsString()
  script_pdf_base64?: string;
}

export class LocalBatchImportDto {
  @IsNotEmpty({ message: 'Đường dẫn thư mục bộ đề không được để trống' })
  @IsString()
  folder_path: string;

  @IsOptional()
  @IsString()
  exam_series?: string;

  @IsOptional()
  @IsNumber()
  release_year?: number;

  @IsOptional()
  @IsArray()
  test_names?: string[];
}
