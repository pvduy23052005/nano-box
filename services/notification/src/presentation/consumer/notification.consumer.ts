import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CreateManyNotificationsDto,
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

type CreateNotificationQueuePayload =
  CreateNotificationDto | CreateManyNotificationsDto;

function isBatchNotificationPayload(
  payload: CreateNotificationQueuePayload,
): payload is CreateManyNotificationsDto {
  return 'recipientIds' in payload && Array.isArray(payload.recipientIds);
}

@Injectable()
export class NotificationConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationConsumer.name);

  constructor(
    private readonly rabbitmqService: RabbitmqService,
    private readonly createNotificationUseCase: CreateNotificationUseCase,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.rabbitmqService.consume<CreateNotificationQueuePayload>(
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
    payload: CreateNotificationQueuePayload,
  ): Promise<void> {
    const metadata = payload.metadata ?? {};
    const savedNotifications = isBatchNotificationPayload(payload)
      ? await this.createNotificationUseCase.executeMany({
          ...payload,
          metadata,
        })
      : [
          await this.createNotificationUseCase.execute({
            ...payload,
            metadata,
          }),
        ];

    if (savedNotifications.length === 0) return;

    const publishResults = await Promise.allSettled(
      savedNotifications.map(async (saved) => {
        await this.rabbitmqService.publish<RealtimeEmitEventPayload>(
          RABBITMQ_TOPOLOGY.EXCHANGES.REALTIME_EVENTS,
          '',
          {
            type: RealtimeEventType.EMIT,
            userIds: [saved.recipientId],
            event: NOTIFICATION_SOCKET_EVENTS.RECEIVE_NOTIFICATION,
            payload: saved,
          },
        );
      }),
    );

    publishResults.forEach((result, index) => {
      if (result.status === 'rejected') {
        const failedId = savedNotifications[index]?.id ?? '';
        this.logger.error(
          `Notification ${failedId} saved, but failed to publish realtime event`,
          result.reason,
        );
      }
    });
  }
}
