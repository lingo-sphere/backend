import { IsArray, IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateMediaCollectionDto {
  @IsNotEmpty({ message: 'Tên bộ sưu tập không được để trống' })
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsNotEmpty({ message: 'collection_type không được để trống' })
  @IsString()
  collection_type: string; // COURSE, VOCABULARY, TOEIC, PODCAST

  @IsOptional()
  @IsString()
  reference_id?: string;

  @IsOptional()
  @IsString()
  cover_media_id?: string;

  @IsOptional()
  @IsBoolean()
  is_public?: boolean;

  @IsOptional()
  @IsArray()
  tags?: string[];
}

export class CollectionFileItemDto {
  @IsNotEmpty()
  @IsString()
  media_id: string;

  @IsOptional()
  @IsNumber()
  order_index?: number;
}

export class AddFilesToCollectionDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CollectionFileItemDto)
  files: CollectionFileItemDto[];
}
