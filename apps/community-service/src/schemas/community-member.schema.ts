// Schema Mongoose định nghĩa thông tin thành viên và quyền phó nhóm.
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { SoftDeleteModel, softDeletePlugin } from 'soft-delete-plugin-mongoose';

export type CommunityMemberDocument = CommunityMember & Document;
export type CommunityMemberModel = SoftDeleteModel<CommunityMemberDocument>;

export class ModeratorPermissions {
  can_delete_messages: boolean;
  can_mute_members: boolean;
  can_kick_members: boolean;
  can_ban_members: boolean;
  can_toggle_room_chat: boolean;
  can_pin_messages: boolean;
}

@Schema({
  collection: 'community_members',
  timestamps: { createdAt: 'joined_at', updatedAt: 'updated_at' },
})
export class CommunityMember {
  _id?: Types.ObjectId | string;

  @Prop({ required: true, unique: true, index: true })
  user_id: string;

  @Prop({ required: true })
  user_name: string;

  @Prop({ required: false })
  user_avatar?: string;

  @Prop({ required: true, default: 'MEMBER', index: true })
  role: string;

  @Prop({ required: true, default: 'LEARNER' })
  badge: string;

  @Prop({ required: true, default: 1 })
  level: number;

  @Prop({
    type: {
      can_delete_messages: { type: Boolean, default: false },
      can_mute_members: { type: Boolean, default: false },
      can_kick_members: { type: Boolean, default: false },
      can_ban_members: { type: Boolean, default: false },
      can_toggle_room_chat: { type: Boolean, default: false },
      can_pin_messages: { type: Boolean, default: false },
    },
    default: () => ({
      can_delete_messages: false,
      can_mute_members: false,
      can_kick_members: false,
      can_ban_members: false,
      can_toggle_room_chat: false,
      can_pin_messages: false,
    }),
  })
  moderator_permissions: ModeratorPermissions;

  @Prop({ default: false, index: true })
  is_banned: boolean;

  @Prop({ required: false })
  banned_reason?: string;

  @Prop({ required: false })
  banned_at?: Date;

  @Prop({ required: false })
  banned_by?: string;

  @Prop({ required: false, index: true })
  muted_until?: Date;

  @Prop({ required: false, index: true })
  kicked_cooldown_until?: Date;

  @Prop({ required: false })
  qualification_type?: string;

  @Prop({ default: () => new Date() })
  joined_at: Date;
}

export const CommunityMemberSchema = SchemaFactory.createForClass(CommunityMember);
CommunityMemberSchema.plugin(softDeletePlugin);
