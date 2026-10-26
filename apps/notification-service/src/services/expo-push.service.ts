// Xử lý gửi thông báo đẩy đến thiết bị di động qua Expo Push Notification API.

import { Injectable, Logger } from '@nestjs/common';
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
    error?: 'DeviceNotRegistered' | 'MessageTooBig' | 'MessageRateExceeded' | 'MismatchSenderId' | 'InvalidCredentials' | string;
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

  async sendPushNotifications(messages: ExpoPushMessage[]): Promise<SendPushResult> {
    const result: SendPushResult = {
      successfulTokens: [],
      failedTokens: [],
      unregisteredTokens: [],
    };

    if (!messages || messages.length === 0) {
      return result;
    }

    const validMessages = messages.filter((msg) => typeof msg.to === 'string' && msg.to.trim().length > 0);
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
              'Accept': 'application/json',
              'Accept-Encoding': 'gzip, deflate',
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          },
        );

        const tickets = response.data?.data;
        if (Array.isArray(tickets)) {
          tickets.forEach((ticket, index) => {
            const token = batch[index].to;
            if (ticket.status === 'ok') {
              result.successfulTokens.push(token);
            } else {
              result.failedTokens.push(token);
              if (ticket.details?.error === 'DeviceNotRegistered') {
                result.unregisteredTokens.push(token);
              }
              this.logger.warn(`Lỗi gửi push đến token ${token}: ${ticket.message || ticket.details?.error}`);
            }
          });
        }
      } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown push error';
        this.logger.error(`Thất bại khi gửi batch push notifications: ${errorMessage}`);
        batch.forEach((msg) => result.failedTokens.push(msg.to));
      }
    }

    return result;
  }
}
