/**
 * @file permission.schema.ts
 * @description Schema Mongoose định nghĩa cấu trúc dữ liệu thực thể permission
 */

import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type PermissionDocument = Permission & Document;
export type PermissionModel = SoftDeleteModel<PermissionDocument>;

@Schema({
  collection: 'permissions',
  timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
})
export class Permission {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  api_path: string;

  @Prop({ required: true, uppercase: true, trim: true })
  method: string;

  @Prop({ required: true, uppercase: true, trim: true, index: true })
  module: string;

  @Prop({ required: false })
  description?: string;

  @Prop({ default: true })
  is_active: boolean;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PermissionSchema = SchemaFactory.createForClass(Permission);
PermissionSchema.plugin(softDeletePlugin);
PermissionSchema.index({ api_path: 1, method: 1 }, { unique: true });
