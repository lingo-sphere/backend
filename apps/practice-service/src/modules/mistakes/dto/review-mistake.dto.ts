// DTO định nghĩa kết quả người dùng ôn tập lại câu hỏi sai

import { IsBoolean, IsNotEmpty, IsString } from 'class-validator';

export class ReviewMistakeDto {
  @IsNotEmpty({ message: 'Đáp án người dùng chọn không được để trống' })
  @IsString()
  selected_answer: string;

  @IsNotEmpty({ message: 'Trạng thái đúng sai không được để trống' })
  @IsBoolean({ message: 'is_correct phải là giá trị boolean' })
  is_correct: boolean;
}
