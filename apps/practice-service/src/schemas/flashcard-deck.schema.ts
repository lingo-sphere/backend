import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type FlashcardDeckDocument = FlashcardDeck & Document;

@Schema({
  collection: 'flashcard_decks',
  timestamps: { createdAt: 'created_at', updatedAt: false },
})
export class FlashcardDeck {
  @Prop({ required: true, index: true })
  user_id: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  description: string;

  @Prop({ default: 0 })
  total_cards: number;

  @Prop({ default: true })
  is_public: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const FlashcardDeckSchema = SchemaFactory.createForClass(FlashcardDeck);
FlashcardDeckSchema.plugin(softDeletePlugin);
