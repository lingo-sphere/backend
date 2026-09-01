/**
 * @file user-daily-journal.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể user-daily-journal
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type UserDailyJournalDocument = UserDailyJournal & Document;
export type UserDailyJournalModel = SoftDeleteModel<UserDailyJournalDocument>;

@Schema({
  collection: 'user_daily_journals',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class UserDailyJournal {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, index: true })
  date: string;

  @Prop({ required: true })
  prompt_theme: string;

  @Prop({ required: false })
  prompt_question?: string;

  @Prop({ required: true })
  content: string;

  @Prop({ required: true, default: 0 })
  word_count: number;

  @Prop({ required: false, default: 0 })
  writing_time_seconds?: number;

  @Prop({ required: false, default: 8.0 })
  overall_score?: number;

  @Prop({ type: Object, default: {} })
  ai_feedback?: {
    grammar_errors?: Array<{ original: string; corrected: string; explanation: string }>;
    strengths?: string[];
    weaknesses?: string[];
    improved_version?: string;
    detailed_feedback?: string;
  };

  @Prop({ default: false })
  is_streak_counted: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const UserDailyJournalSchema = SchemaFactory.createForClass(UserDailyJournal);
UserDailyJournalSchema.plugin(softDeletePlugin);
UserDailyJournalSchema.index({ user_id: 1, date: 1 }, { unique: true });
