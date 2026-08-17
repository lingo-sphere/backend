import { IsNotEmpty, IsString } from 'class-validator';

export class GenerateAiDto {
  @IsString({ message: 'Câu lệnh Prompt cho AI phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Câu lệnh Prompt cho AI không được để trống' })
  prompt: string;
}
