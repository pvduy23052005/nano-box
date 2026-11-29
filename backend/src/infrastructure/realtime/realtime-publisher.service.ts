import {
  RealtimeEventType,
  type RealtimeEventMessage,
} from './realtime.type';
import { Injectable, Logger } from '@nestjs/common';
import { RABBITMQ_TOPOLOGY } from '../configs/rabbitmq.config';
import { RabbitmqService } from '../rabbitmq/rabbitmq.service';

@Injectable()
export class RealtimePublisherService {
  private readonly logger = new Logger(RealtimePublisherService.name);
  constructor(private readonly rabbitmqService: RabbitmqService) {}

  async emit(
    userIds: string | string[],
    event: string,
    payload: unknown,
  ): Promise<void> {
    const targetUserIds = this.normalizeUserIds(userIds);
    const trimmedEvent = event.trim();
    if (targetUserIds.length === 0 || !trimmedEvent) {
      return;
    }

    await this.publishCommand({
      type: RealtimeEventType.EMIT,
      userIds: targetUserIds,
      event: trimmedEvent,
      payload,
    });
  }

  async socketsLeave(
    userIds: string | string[],
    leaveRoomId: string,
  ): Promise<void> {
    const targetUserIds = this.normalizeUserIds(userIds);
    const trimmedLeaveRoomId = leaveRoomId.trim();
    if (targetUserIds.length === 0 || !trimmedLeaveRoomId) {
      return;
    }

    await this.publishCommand({
      type: RealtimeEventType.SOCKETS_LEAVE,
      userIds: targetUserIds,
      leaveRoomId: trimmedLeaveRoomId,
    });
  }

  private normalizeUserIds(userIds: string | string[]): string[] {
    const userIdList = Array.isArray(userIds) ? userIds : [userIds];
    return Array.from(
      new Set(
        userIdList
          .filter((userId): userId is string => typeof userId === 'string')
          .map((userId) => userId.trim())
          .filter(Boolean),
      ),
    );
  }

  private async publishCommand(message: RealtimeEventMessage): Promise<void> {
    try {
      await this.rabbitmqService.publish(
        RABBITMQ_TOPOLOGY.EXCHANGES.REALTIME_EVENTS,
        '',
        message,
      );
    } catch (error) {
      this.logger.error(
        `Failed to publish realtime command "${message.type}"`,
        error,
      );
    }
  }
}
