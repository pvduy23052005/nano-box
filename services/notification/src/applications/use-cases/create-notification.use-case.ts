import { NotificationRepositoryAdapter } from '../ports/notification.port';
import { NotificationEntity } from '../../domain/notification.entity';
import {
  NotificationMetadata,
  NotificationProps,
  NotificationType,
} from '../../domain/notification.type';

export interface CreateNotificationDto {
  recipientId: string;
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  type: NotificationType;
  title: string;
  content: string;
  metadata: NotificationMetadata;
}

export interface CreateManyNotificationsDto {
  recipientIds: string[];
  senderId: string;
  senderName?: string;
  senderAvatar?: string;
  type: NotificationType;
  title: string;
  content: string;
  metadata: NotificationMetadata;
}

export class CreateNotificationUseCase {
  constructor(
    private readonly notificationRepository: NotificationRepositoryAdapter,
  ) {}

  async execute(dto: CreateNotificationDto): Promise<NotificationProps> {
    const notification = NotificationEntity.create(dto);
    return await this.notificationRepository.save(notification);
  }

  async executeMany(
    dto: CreateManyNotificationsDto,
  ): Promise<NotificationProps[]> {
    const recipientIds = Array.from(
      new Set(
        (dto.recipientIds || [])
          .map((id) => (typeof id === 'string' ? id.trim() : ''))
          .filter((id) => id.length > 0),
      ),
    );
    if (recipientIds.length === 0) return [];

    const notifications = recipientIds.map((recipientId) =>
      NotificationEntity.create({
        recipientId,
        senderId: dto.senderId,
        senderName: dto.senderName,
        senderAvatar: dto.senderAvatar,
        type: dto.type,
        title: dto.title,
        content: dto.content,
        metadata: dto.metadata,
      }),
    );

    return await this.notificationRepository.saveMany(notifications);
  }
}
