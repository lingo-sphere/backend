import { IsInt, Min } from 'class-validator';

export class AddXpDto {
  @IsInt({ message: 'Số điểm XP phải là số nguyên' })
  @Min(1, { message: 'Số điểm XP cộng thêm phải lớn hơn hoặc bằng 1' })
  xp_amount: number;
}

export class AddGemsDto {
  @IsInt({ message: 'Số đá quý (Gems) phải là số nguyên' })
  @Min(1, { message: 'Số đá quý cộng thêm phải lớn hơn hoặc bằng 1' })
  gems_amount: number;
}
