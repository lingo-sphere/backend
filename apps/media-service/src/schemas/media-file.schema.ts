// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể tệp media lưu trữ.

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type MediaFileDocument = MediaFile & Document;
export type MediaFileModel = SoftDeleteModel<MediaFileDocument>;

export enum MediaOwnerType {
  SYSTEM = 'SYSTEM',
  USER = 'USER',
  ADMIN = 'ADMIN',
  COURSE_VIDEO = 'COURSE_VIDEO',
  COURSE_THUMBNAIL = 'COURSE_THUMBNAIL',
  EXAM_AUDIO = 'EXAM_AUDIO',
  VOCABULARY_AUDIO = 'VOCABULARY_AUDIO',
  USER_AVATAR = 'USER_AVATAR',
  DOCUMENT_PDF = 'DOCUMENT_PDF',
  IPA_AUDIO = 'IPA_AUDIO', // Audio files cho IPA symbols
  OTHER = 'OTHER',
}

export enum MediaContentType {
  AUDIO = 'AUDIO',
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  DOCUMENT = 'DOCUMENT',
}

export enum MediaStatus {
  TEMP = 'TEMP',
  CONFIRMED = 'CONFIRMED',
}

@Schema({
  collection: 'media_files',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class MediaFile {
  created_at?: Date;
  updated_at?: Date;
  @Prop() upload_state?: string;
  @Prop() upload_auto_confirm?: boolean;
  @Prop() upload_quota_counted?: boolean;
  @Prop() upload_quota_released?: boolean;
  @Prop() upload_error?: string;
  @Prop() upload_url_expires_at?: Date;
  @Prop() reference_hold_until?: Date;
  @Prop() recording_source?: string;
  @Prop() content_sha256?: string;
  @Prop({ type: [String], default: [] }) content_ids?: string[];
  @Prop({ required: false })
  tts_text_hash?: string;

  @Prop({ required: false })
  tts_voice?: string;
  @Prop({ required: true })
  filename: string;

  @Prop({ required: true, unique: true, index: true })
  storage_key: string;

  @Prop({ required: true })
  file_path: string;

  @Prop({ required: true, index: true })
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

  @Prop({ required: false })
  thumbnail_file_path?: string;


  @Prop({ required: true, default: MediaOwnerType.USER, index: true })
  media_owner_type: string;

  @Prop({ required: false, enum: MediaContentType, index: true })
  content_type: string;

  @Prop({ required: false, index: true })
  user_id?: string;

  @Prop({ required: false, index: true })
  user_content_type?: string;

  @Prop({ required: false, index: true })
  content_id?: string;

  @Prop({ required: false })
  meaning_index?: number;

  @Prop({ required: false })
  alt_text_en?: string;

  @Prop({ required: false })
  alt_text_vi?: string;

  @Prop({ default: false })
  is_high_quality: boolean;

  @Prop({ default: false })
  is_verified: boolean;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ enum: MediaStatus, default: MediaStatus.TEMP, index: true })
  status: string;

  @Prop({ default: 0 })
  usage_count: number;

  @Prop({ required: false })
  source?: string;

  @Prop({ required: false })
  license?: string;

  @Prop({ required: false })
  uploaded_by?: string;

  @Prop({ default: () => new Date() })
  original_uploaded_at: Date;

  @Prop({ required: false })
  retention_days?: number;

  @Prop({ required: false })
  expires_at?: Date;

  @Prop({ default: false })
  is_marked_for_deletion: boolean;

  @Prop({ required: false })
  deletion_lease_token?: string;

  @Prop({ required: false })
  deletion_lease_until?: Date;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const MediaFileSchema = SchemaFactory.createForClass(MediaFile);
MediaFileSchema.plugin(softDeletePlugin);
MediaFileSchema.index({ user_content_type: 1, content_id: 1 });
MediaFileSchema.index({ content_type: 1, is_active: 1 });
