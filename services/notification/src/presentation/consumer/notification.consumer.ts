import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CreateNotificationDto,
  CreateNotificationUseCase,
} from '../../applications/use-cases/create-notification.use-case';
import {
  NOTIFICATION_SOCKET_EVENTS,
  RealtimeEventType,
  type RealtimeEmitEventPayload,
} from './notification-socket.type';
import { RABBITMQ_TOPOLOGY } from '../../infrastructure/configs/rabbitmq.config';
import { RabbitmqService } from '../../infrastructure/rabbitmq/rabbitmq.service';

@Injectable()
export class NotificationConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationConsumer.name);

  constructor(
    private readonly rabbitmqService: RabbitmqService,
    private readonly createNotificationUseCase: CreateNotificationUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbitmqService.consume<CreateNotificationDto>(
      RABBITMQ_TOPOLOGY.QUEUES.NOTIFICATION_CREATE,
      async (payload) => {
        await this.handleCreateNotification(payload);
      },
    );

    this.logger.log(
      `Consuming queue "${RABBITMQ_TOPOLOGY.QUEUES.NOTIFICATION_CREATE}"`,
    );
  }

  private async handleCreateNotification(
    payload: CreateNotificationDto,
  ): Promise<void> {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Invalid notification payload received from RabbitMQ');
    }

    const saved = await this.createNotificationUseCase.execute({
      ...payload,
      metadata: payload.metadata ?? {},
    });

    try {
      await this.rabbitmqService.publish<RealtimeEmitEventPayload>(
        RABBITMQ_TOPOLOGY.EXCHANGES.REALTIME_EVENTS,
        '',
        {
          type: RealtimeEventType.EMIT,
          rooms: [saved.recipientId],
          event: NOTIFICATION_SOCKET_EVENTS.RECEIVE_NOTIFICATION,
          payload: saved,
        },
      );
    } catch (error) {
      this.logger.error(
        `Notification ${saved.id ?? ''} saved, but failed to publish realtime event`,
        error,
      );
    }
  }
}
