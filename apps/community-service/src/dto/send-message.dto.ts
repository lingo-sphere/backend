// DTO định nghĩa dữ liệu yêu cầu gửi tin nhắn phòng chat.
import { IsArray, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class SendMessageDto {
  @IsNotEmpty({ message: 'Nội dung tin nhắn không được để trống' })
  @IsString({ message: 'Nội dung tin nhắn phải là chuỗi ký tự' })
  @MaxLength(2000, { message: 'Tin nhắn không được vượt quá 2000 ký tự' })
  content: string;

  @IsOptional()
  @IsArray({ message: 'Danh sách tệp đính kèm phải là mảng' })
  @IsString({ each: true, message: 'Đường dẫn tệp đính kèm phải là chuỗi' })
  attachments?: string[];

  @IsOptional()
  @IsString({ message: 'ID tin nhắn trả lời phải là chuỗi' })
  reply_to_message_id?: string;
}
