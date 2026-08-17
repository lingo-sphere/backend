import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserXpLogDocument = UserXpLog & Document;

@Schema({
  collection: 'user_xp_logs',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class UserXpLog {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  amount: number;

  @Prop({ required: true })
  source: string;

  @Prop({ required: false })
  description: string;
}

export const UserXpLogSchema = SchemaFactory.createForClass(UserXpLog);
