// DTO gửi danh sách câu sai và cấu trúc phản hồi giải thích câu sai từ AI.

import { IsArray, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class WrongQuestionItemDto {
  @IsOptional() @IsString()
  skill_type?: string;

  @IsOptional() @IsString()
  domain?: string;

  @IsOptional()
  question_number?: number;

  @IsOptional() @IsString()
  question_id?: string;

  @IsOptional() @IsString()
  context_id?: string;

  @IsNotEmpty()
  @IsString()
  question_text: string;

  @IsNotEmpty()
  @IsString()
  user_selected_answer: string;

  @IsNotEmpty()
  @IsString()
  correct_answer: string;

  @IsOptional()
  @IsString()
  category?: string;
}

export class ExplainTestMistakesDto {
  @IsOptional()
  @IsString()
  test_title?: string;

  @IsOptional()
  @IsString()
  test_type?: string;

  @IsArray()
  @IsNotEmpty()
  wrong_questions: WrongQuestionItemDto[];
}

export interface AiExplanationDetail {
  question_number?: number;
  question_text?: string;
  user_selected?: string;
  correct_answer?: string;
  why_wrong?: string;
  why_correct?: string;
  trap_identified?: string;
  recommended_topic?: string;
  study_focus?: string;
  /** true nếu lời giải thích lấy từ kho đã lưu (không tốn token AI). */
  from_cache?: boolean;
}

export interface AiExplanationResponse {
  summary?: string;
  overall_advice?: string;
  explanations?: AiExplanationDetail[];
  /** Số câu được trả từ kho đã lưu thay vì gọi AI. */
  cached_count?: number;
}
