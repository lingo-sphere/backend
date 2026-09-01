/**
 * @file wishlist.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể wishlist
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Model } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type WishlistDocument = Wishlist & Document;
export type WishlistModel = SoftDeleteModel<WishlistDocument>;

@Schema({ _id: false })
export class WishlistItem {
  @Prop({ required: true })
  course_id: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: false })
  thumbnail_url: string;

  @Prop({ required: false })
  instructor_name: string;

  @Prop({ required: true, default: 0 })
  price: number;

  @Prop({ required: false, default: 0 })
  discount_price?: number;

  @Prop({ required: false })
  category?: string;

  @Prop({ required: false })
  level?: string;

  @Prop({ default: Date.now })
  added_at: Date;
}

export const WishlistItemSchema = SchemaFactory.createForClass(WishlistItem);

@Schema({
  collection: 'wishlists',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Wishlist {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ type: [WishlistItemSchema], default: [] })
  items: WishlistItem[];

  @Prop({ default: 0 })
  total_items: number;
}

export const WishlistSchema = SchemaFactory.createForClass(Wishlist);
WishlistSchema.plugin(softDeletePlugin);
