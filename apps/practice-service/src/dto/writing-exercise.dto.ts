import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateWritingExerciseDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  title_vi?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty()
  @IsString()
  exercise_type: string; // SENTENCE_ARRANGEMENT, SENTENCE_COMPLETION, PARAPHRASING, KEYWORD_WRITING, TOPIC_WRITING

  @IsNotEmpty()
  @IsString()
  writing_level: string; // BASIC, INTERMEDIATE, ADVANCED

  @IsNotEmpty()
  @IsString()
  prompt_en: string;

  @IsOptional()
  @IsString()
  prompt_vi?: string;

  @IsOptional()
  @IsString()
  instructions?: string;

  @IsOptional()
  @IsString()
  reference_media_id?: string;

  @IsOptional()
  @IsString()
  expected_answer?: string;

  @IsOptional()
  @IsArray()
  keywords?: string[];

  @IsOptional()
  min_words?: number;

  @IsOptional()
  max_words?: number;
}

export class SubmitWritingSubmissionDto {
  @IsNotEmpty()
  exercise_id: string;

  @IsOptional()
  session_id?: string;

  @IsNotEmpty({ message: 'Nội dung bài viết không được để trống' })
  @IsString()
  content: string;

  @IsOptional()
  writing_time_seconds?: number;
}
