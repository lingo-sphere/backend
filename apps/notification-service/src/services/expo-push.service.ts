// Xử lý gửi thông báo đẩy đến thiết bị di động qua Expo Push Notification API.

import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectModel } from '@nestjs/mongoose';
import {
  DeviceRegistration,
  DeviceRegistrationModel,
} from '@apps/notification-service/src/schemas/device-registration.schema';
import {
  NotificationDeliveryLog,
  NotificationDeliveryLogModel,
} from '@apps/notification-service/src/schemas/notification-delivery-log.schema';
import axios from 'axios';

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: string;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
  badge?: number;
}

export interface ExpoPushTicket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: {
    error?:
      | 'DeviceNotRegistered'
      | 'MessageTooBig'
      | 'MessageRateExceeded'
      | 'MismatchSenderId'
      | 'InvalidCredentials'
      | string;
  };
}

export interface SendPushResult {
  successfulTokens: string[];
  failedTokens: string[];
  unregisteredTokens: string[];
}

@Injectable()
export class ExpoPushService {
  private readonly logger = new Logger(ExpoPushService.name);
  private readonly expoPushUrl = 'https://exp.host/--/api/v2/push/send';

  constructor(
    @InjectModel(DeviceRegistration.name)
    private readonly devices: DeviceRegistrationModel,
    @InjectModel(NotificationDeliveryLog.name)
    private readonly deliveryLogs: NotificationDeliveryLogModel,
  ) {}

  @Cron('*/5 * * * *', { name: 'expo-push-receipts' })
  async checkPendingReceipts() {
    const now = Date.now();
    const devices = await this.devices
      .find({ 'push_receipts.0': { $exists: true } })
      .lean()
      .exec();
    for (const device of devices) {
      const ready = device.push_receipts.filter(
        (receipt) =>
          now - new Date(receipt.created_at).getTime() >= 15 * 60 * 1000,
      );
      if (ready.length === 0) continue;
      try {
        const response = await axios.post<{
          data: Record<string, ExpoPushTicket>;
        }>(
          this.expoPushUrl.replace(/send$/, 'getReceipts'),
          { ids: ready.map((receipt) => receipt.ticket_id) },
          { timeout: 10000 },
        );
        for (const receipt of ready) {
          const result = response.data.data?.[receipt.ticket_id];
          const expired =
            now - new Date(receipt.created_at).getTime() >= 24 * 60 * 60 * 1000;
          if (!result && !expired) continue;
          const claimed = await this.devices.updateOne(
            {
              device_id: device.device_id,
              'push_receipts.ticket_id': receipt.ticket_id,
            },
            { $pull: { push_receipts: { ticket_id: receipt.ticket_id } } },
          );
          if (claimed.modifiedCount === 0) continue;
          if (result?.details?.error === 'DeviceNotRegistered') {
            await this.devices.updateMany(
              { push_token: receipt.token },
              { $set: { is_active: false, is_token_active: false } },
            );
          }
          await this.deliveryLogs.create({
            user_id: receipt.user_id,
            channel: 'PUSH',
            status: !result
              ? 'RECEIPT_EXPIRED'
              : result.status === 'ok'
              ? 'PROVIDER_ACCEPTED'
              : 'FAILED',
            error_message: result?.message || result?.details?.error,
            sent_at: new Date(),
          });
        }
      } catch (error) {
        this.logger.warn(
          `Push receipt check failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
  }

  async sendPushNotifications(
    messages: ExpoPushMessage[],
  ): Promise<SendPushResult> {
    const result: SendPushResult = {
      successfulTokens: [],
      failedTokens: [],
      unregisteredTokens: [],
    };

    if (!messages || messages.length === 0) {
      return result;
    }

    const validMessages = messages.filter(
      (msg) => typeof msg.to === 'string' && msg.to.trim().length > 0,
    );
    if (validMessages.length === 0) {
      return result;
    }

    const batchSize = 100;
    for (let i = 0; i < validMessages.length; i += batchSize) {
      const batch = validMessages.slice(i, i + batchSize);
      try {
        const response = await axios.post<{ data: ExpoPushTicket[] }>(
          this.expoPushUrl,
          batch,
          {
            headers: {
              Accept: 'application/json',
              'Accept-Encoding': 'gzip, deflate',
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          },
        );

        const tickets = response.data?.data;
        if (Array.isArray(tickets)) {
          for (const [index, ticket] of tickets.entries()) {
            const message = batch[index];
            if (!message) continue;
            const token = message.to;
            if (ticket.status === 'ok') {
              result.successfulTokens.push(token);
              if (ticket.id)
                await this.devices.updateMany(
                  { push_token: token, is_active: true },
                  {
                    $push: {
                      push_receipts: {
                        $each: [
                          {
                            ticket_id: ticket.id,
                            token,
                            user_id: message.data?.recipient_id,
                            created_at: new Date(),
                          },
                        ],
                        $slice: -1000,
                      },
                    },
                  },
                );
            } else {
              result.failedTokens.push(token);
              if (ticket.details?.error === 'DeviceNotRegistered') {
                result.unregisteredTokens.push(token);
              }
              this.logger.warn(
                `Push request rejected: ${
                  ticket.message || ticket.details?.error
                }`,
              );
            }
          }
        }
      } catch (error: unknown) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown push error';
        this.logger.error(
          `Thất bại khi gửi batch push notifications: ${errorMessage}`,
        );
        batch.forEach((msg) => result.failedTokens.push(msg.to));
      }
    }

    return result;
  }
}
