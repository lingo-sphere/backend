/**
 * @file user-note.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-note
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserNoteDocument = UserNote & Document;
export type UserNoteModel = SoftDeleteModel<UserNoteDocument>;

export enum NoteTargetType {
  VOCABULARY = 'VOCABULARY',
  GRAMMAR = 'GRAMMAR',
  IPA = 'IPA',
  PRACTICE_QUESTION = 'PRACTICE_QUESTION',
  LISTENING_SEGMENT = 'LISTENING_SEGMENT',
  SPEAKING_EXERCISE = 'SPEAKING_EXERCISE',
  WRITING_EXERCISE = 'WRITING_EXERCISE',
}

@Schema({
  collection: 'user_notes',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserNote {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: false })
  title?: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, enum: NoteTargetType, index: true })
  target_type: string;

  @Prop({ required: true, index: true })
  target_id: string;

  @Prop({ default: false, index: true })
  is_pinned: boolean;

  @Prop({ required: true, default: 'ACTIVE', index: true })
  status: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserNoteSchema = SchemaFactory.createForClass(UserNote);
UserNoteSchema.plugin(softDeletePlugin);
UserNoteSchema.index({ user_id: 1, target_type: 1, target_id: 1 });
