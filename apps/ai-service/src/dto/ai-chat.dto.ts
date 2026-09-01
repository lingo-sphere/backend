/**
 * @file ai-chat.dto.ts
 * @description DTO giao tiếp với trợ lý học tập AI thông minh
 */

import { IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import { AiChatSessionType } from '@apps/ai-service/src/schemas/ai-chat-session.schema';
import { AiChatMessageType } from '@apps/ai-service/src/schemas/ai-chat-message.schema';

export class CreateChatSessionDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsNotEmpty({ message: 'session_type không được để trống' })
  @IsEnum(AiChatSessionType, { message: 'session_type phải là TUTOR, GRAMMAR, VOCABULARY, TOEIC hoặc GENERAL' })
  session_type: string;

  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}

export class SendChatMessageDto {
  @IsNotEmpty({ message: 'session_id không được để trống' })
  @IsString()
  session_id: string;

  @IsNotEmpty({ message: 'message không được để trống' })
  @IsString()
  message: string;

  @IsOptional()
  @IsEnum(AiChatMessageType)
  message_type?: string;

  @IsOptional()
  include_translation?: boolean;
}
