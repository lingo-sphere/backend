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
  api_path: string; // VD: /courses, /courses/:id/approval-status

  @Prop({ required: true, uppercase: true, trim: true })
  method: string; // GET, POST, PUT, DELETE, PATCH

  @Prop({ required: true, uppercase: true, trim: true, index: true })
  module: string; // AUTH, COURSES, EXAMS, PRACTICE, VOCABULARY, USERS, NOTIFICATIONS, AI, ROLES, PERMISSIONS

  @Prop({ required: false })
  description?: string;

  @Prop({ default: false })
  isDeleted?: boolean;

  @Prop({ required: false })
  deletedAt?: Date;
}

export const PermissionSchema = SchemaFactory.createForClass(Permission);
PermissionSchema.plugin(softDeletePlugin);
PermissionSchema.index({ api_path: 1, method: 1 }, { unique: true });
