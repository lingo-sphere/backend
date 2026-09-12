/**
 * @file user-note.service.ts
 * @description Service xử lý thông tin tài khoản, thống kê học tập, thành tích và gói cước
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { UserNote, UserNoteModel } from '@apps/user-service/src/schemas/user-note.schema';
import { UserBehaviorTracking, UserBehaviorTrackingModel } from '@apps/user-service/src/schemas/user-behavior-tracking.schema';
import { CreateUserNoteDto, UpdateUserNoteDto } from '@apps/user-service/src/dto/user-note.dto';
import { TrackBehaviorDto } from '@apps/user-service/src/dto/track-behavior.dto';

@Injectable()
export class UserNoteService {
  constructor(
    @InjectModel(UserNote.name) private readonly noteModel: UserNoteModel,
    @InjectModel(UserBehaviorTracking.name) private readonly behaviorModel: UserBehaviorTrackingModel,
  ) {}

  async createUserNote(userId: string, dto: CreateUserNoteDto) {
    const { title, content, target_type, target_id, is_pinned } = dto;
    return this.noteModel.create({
      user_id: userId,
      title,
      content,
      target_type,
      target_id,
      is_pinned: is_pinned,
    });
  }

  async getUserNotes(userId: string, targetType?: string, targetId?: string) {
    const filter: Record<string, unknown> = { user_id: userId, status: { $ne: 'DELETED' } };
    if (targetType) filter.target_type = targetType;
    if (targetId) filter.target_id = targetId;
    return this.noteModel.find(filter).sort({ is_pinned: -1, created_at: -1 }).exec();
  }

  @ValidateObjectId()
  async updateUserNote(userId: string, noteId: string, dto: UpdateUserNoteDto) {
    const { title, content, is_pinned, status } = dto;
    const note = await this.noteModel.findOneAndUpdate(
      { _id: noteId, user_id: userId },
      {
        $set: {
          title,
          content,
          is_pinned,
          status,
        },
      },
      { new: true },
    );
    if (!note) throw new NotFoundException('Không tìm thấy ghi chú');
    return note;
  }

  @ValidateObjectId()
  async deleteUserNote(userId: string, noteId: string) {
    const note = await this.noteModel.findOneAndUpdate(
      { _id: noteId, user_id: userId },
      { $set: { status: 'DELETED' } },
      { new: true },
    );
    if (!note) throw new NotFoundException('Không tìm thấy ghi chú');
    return { success: true, message: 'Đã xóa ghi chú thành công' };
  }

  async trackBehavior(userId: string, dto: TrackBehaviorDto, ip?: string, userAgent?: string) {
    const { event_type, event_data, session_duration_seconds, platform, device_type } = dto;
    return this.behaviorModel.create({
      user_id: userId,
      event_type,
      event_data: event_data,
      session_duration_seconds: session_duration_seconds,
      platform: platform ? platform : 'WEB',
      device_type,
      ip_address: ip,
      user_agent: userAgent,
    });
  }

  async resetUserNotesAndBehavior(userId: string) {
    if (!userId) {
      return { success: false, message: 'Thiếu userId' };
    }
    await Promise.all([
      this.noteModel.deleteMany({ user_id: userId }).exec(),
      this.behaviorModel.deleteMany({ user_id: userId }).exec(),
    ]);
    return { success: true };
  }
}
