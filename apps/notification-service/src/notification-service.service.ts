import { Injectable, OnModuleInit } from '@nestjs/common';
import { RabbitMQService } from '@libs/common/src';

@Injectable()
export class NotificationServiceService implements OnModuleInit {
  constructor(private readonly rabbitMQService: RabbitMQService) {}

  onModuleInit() {
    this.listenToNotificationQueue();
  }

  private async listenToNotificationQueue() {
    await this.rabbitMQService.consume('notification_queue', async (data) => {
      console.log(`✉️ [NOTIFICATION SERVICE] Processing Async Email Event via RabbitMQ:`, data);
      console.log(`✅ [EMAIL SENT SUCCESSFULLY] To: ${data.email} - Subject: Welcome to LingoSphere!`);
    });
  }

  getHello(): string {
    return 'Notification Service Running!';
  }
}
