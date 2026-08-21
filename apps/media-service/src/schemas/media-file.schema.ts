import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaFileDocument = MediaFile & Document;
export type MediaFileModel = SoftDeleteModel<MediaFileDocument>;

export enum MediaOwnerType {
  COURSE_VIDEO = 'COURSE_VIDEO',
  COURSE_THUMBNAIL = 'COURSE_THUMBNAIL',
  EXAM_AUDIO = 'EXAM_AUDIO',
  VOCABULARY_AUDIO = 'VOCABULARY_AUDIO',
  USER_AVATAR = 'USER_AVATAR',
  DOCUMENT_PDF = 'DOCUMENT_PDF',
  OTHER = 'OTHER',
}

@Schema({
  collection: 'media_files',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MediaFile {
  @Prop({ required: true })
  filename: string;

  @Prop({ required: true, unique: true, index: true })
  storage_key: string;

  @Prop({ required: true })
  file_path: string;

  @Prop({ required: true })
  mime_type: string;

  @Prop({ required: true })
  file_size_bytes: number;

  @Prop({ required: false })
  width?: number;

  @Prop({ required: false })
  height?: number;

  @Prop({ required: false })
  duration_seconds?: number;

  @Prop({ required: false })
  thumbnail_storage_key?: string;

  @Prop({ required: true, enum: MediaOwnerType, default: MediaOwnerType.OTHER })
  media_owner_type: string;

  @Prop({ required: false, index: true })
  user_id?: string;

  @Prop({ default: false })
  is_verified: boolean;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MediaFileSchema = SchemaFactory.createForClass(MediaFile);
MediaFileSchema.plugin(softDeletePlugin);
