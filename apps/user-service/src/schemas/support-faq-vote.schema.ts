// Schema Mongoose lưu lượt đánh giá hữu ích (like/dislike) của người dùng cho từng câu hỏi FAQ hỗ trợ.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model } from 'mongoose';

export type SupportFaqVoteDocument = SupportFaqVote & Document;
export type SupportFaqVoteModel = Model<SupportFaqVoteDocument>;

export enum FaqVoteType {
  LIKE = 'LIKE',
  DISLIKE = 'DISLIKE',
}

@Schema({
  collection: 'support_faq_votes',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class SupportFaqVote {
  @Prop({ required: true, index: true })
  faq_id: string;

  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true, enum: FaqVoteType, index: true })
  vote_type: FaqVoteType;
}

export const SupportFaqVoteSchema = SchemaFactory.createForClass(SupportFaqVote);
SupportFaqVoteSchema.index({ faq_id: 1, user_id: 1 }, { unique: true });
