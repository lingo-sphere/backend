// Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể cart
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CartDocument = Cart & Document;
export type CartModel = SoftDeleteModel<CartDocument>;

@Schema({ _id: false })
export class CartItem {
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

  @Prop({ default: Date.now })
  added_at: Date;
}

export const CartItemSchema = SchemaFactory.createForClass(CartItem);

@Schema({
  collection: 'carts',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Cart {
  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ type: [CartItemSchema], default: [] })
  items: CartItem[];

  @Prop({ default: 0 })
  total_amount: number;

  @Prop({ default: 0 })
  total_items: number;
}

export const CartSchema = SchemaFactory.createForClass(Cart);
CartSchema.plugin(softDeletePlugin);
