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
    });
  }

  getHello(): string {
    return 'Notification Service Running!';
  }
}
