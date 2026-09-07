// Service quản lý thông báo trong ứng dụng, tùy chọn nhận tin và đăng ký thiết bị người dùng.

import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ValidateObjectId } from '@libs/common/src';
import { Notification, NotificationModel } from '@apps/notification-service/src/schemas/notification.schema';
import { UserNotificationPreference, UserNotificationPreferenceModel } from '@apps/notification-service/src/schemas/user-notification-preference.schema';
import { DeviceRegistration, DeviceRegistrationModel } from '@apps/notification-service/src/schemas/device-registration.schema';
import { NotificationDeliveryLog, NotificationDeliveryLogModel } from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import { CreateNotificationDto } from '@apps/notification-service/src/dto/notification.dto';
import { UpdateUserPreferenceDto } from '@apps/notification-service/src/dto/user-preference.dto';
import { RegisterDeviceDto } from '@apps/notification-service/src/dto/device-registration.dto';

@Injectable()
export class InAppNotificationService {
  constructor(
    @InjectModel(Notification.name) private readonly notificationModel: NotificationModel,
    @InjectModel(UserNotificationPreference.name) private readonly preferenceModel: UserNotificationPreferenceModel,
    @InjectModel(DeviceRegistration.name) private readonly deviceModel: DeviceRegistrationModel,
    @InjectModel(NotificationDeliveryLog.name) private readonly deliveryLogModel: NotificationDeliveryLogModel,
  ) {}

  async createNotification(dto: CreateNotificationDto) {
    const {
      recipient_id,
      recipient_type,
      notification_type,
      notification_category,
      channels,
      title,
      title_vi,
      content,
      content_vi,
      data,
      action_type,
      action_url,
      source_service,
      source_type,
      source_id,
      priority,
    } = dto;

    const notif = await this.notificationModel.create({
      recipient_id,
      recipient_type,
      notification_type,
      notification_category,
      channels,
      title,
      title_vi: title_vi ? title_vi : title,
      content,
      content_vi: content_vi ? content_vi : content,
      data,
      action_type,
      action_url,
      source_service,
      source_type,
      source_id,
      priority,
      is_read: false,
    });

    await this.deliveryLogModel.create({
      notification_id: notif._id,
      user_id: recipient_id,
      channel: 'IN_APP',
      status: 'DELIVERED',
    });

    return notif;
  }

  @ValidateObjectId()
  async getUserNotifications(userId: string, isRead?: boolean, category?: string) {
    const filter: Record<string, unknown> = { recipient_id: userId };
    if (isRead !== undefined) filter.is_read = isRead;
    if (category) filter.notification_category = category;

    return this.notificationModel
      .find(filter)
      .sort({ created_at: -1 })
      .limit(50)
      .exec();
  }

  @ValidateObjectId()
  async markAsRead(notificationId: string, userId?: string) {
    const filter: Record<string, unknown> = { _id: notificationId };
    if (userId) filter.recipient_id = userId;

    return this.notificationModel.findOneAndUpdate(
      filter,
      { $set: { is_read: true, read_at: new Date() } },
      { new: true },
    );
  }

  @ValidateObjectId()
  async markAllAsRead(userId: string) {
    return this.notificationModel.updateMany(
      { recipient_id: userId, is_read: false },
      { $set: { is_read: true, read_at: new Date() } },
    );
  }

  async getUserPreferences(userId: string) {
    let pref = await this.preferenceModel.findOne({ user_id: userId });
    if (!pref) {
      pref = await this.preferenceModel.create({
        user_id: userId,
        all_notifications_enabled: true,
        marketing_enabled: false,
        quiet_hours_enabled: false,
        quiet_hours_start: '22:00',
        quiet_hours_end: '07:00',
        timezone: 'Asia/Ho_Chi_Minh',
        email_enabled: true,
        push_enabled: true,
      });
    }
    return pref;
  }

  async updateUserPreferences(userId: string, dto: UpdateUserPreferenceDto) {
    const {
      all_notifications_enabled,
      marketing_enabled,
      category_settings,
      quiet_hours_enabled,
      quiet_hours_start,
      quiet_hours_end,
      timezone,
      disable_weekends,
      preferred_language,
      email_enabled,
      push_enabled,
    } = dto;

    return this.preferenceModel.findOneAndUpdate(
      { user_id: userId },
      {
        $set: {
          all_notifications_enabled,
          marketing_enabled,
          category_settings,
          quiet_hours_enabled,
          quiet_hours_start,
          quiet_hours_end,
          timezone,
          disable_weekends,
          preferred_language,
          email_enabled,
          push_enabled,
        },
      },
      { upsert: true, new: true },
    );
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    const { device_id, platform, platform_version, push_token, push_provider, device_name, device_model, app_version } = dto;
    return this.deviceModel.findOneAndUpdate(
      { device_id },
      {
        $set: {
          user_id: userId,
          platform,
          platform_version,
          push_token,
          push_provider,
          device_name,
          device_model,
          app_version,
          is_active: true,
          last_active_at: new Date(),
        },
      },
      { upsert: true, new: true },
    );
  }

  async unregisterDevice(userId: string, deviceId: string) {
    await this.deviceModel.findOneAndUpdate(
      { device_id: deviceId, user_id: userId },
      { $set: { is_active: false } },
    );
    return { message: 'Đã hủy đăng ký thiết bị thành công', device_id: deviceId };
  }
}
