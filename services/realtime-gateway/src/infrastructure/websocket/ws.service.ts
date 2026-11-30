import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

@Injectable()
export class WebsocketService {
  public server: Server | null = null;

  emitToUsers(
    userIds: string | string[],
    event: string,
    payload: unknown,
  ): void {
    const trimmedEvent = event.trim();
    if (!trimmedEvent) {
      return;
    }

    const validUserIds = this.normalizeUserIds(userIds);
    if (validUserIds.length === 0) {
      return;
    }

    if (!this.server) {
      throw new Error('Socket.IO server is not initialized');
    }

    this.server.to(validUserIds).emit(trimmedEvent, payload);
  }

  leaveRoom(userIds: string | string[], roomToLeave: string): void {
    const trimmedRoom = roomToLeave.trim();
    if (!trimmedRoom) {
      return;
    }

    const validUserIds = this.normalizeUserIds(userIds);
    if (validUserIds.length === 0) {
      return;
    }

    if (!this.server) {
      throw new Error('Socket.IO server is not initialized');
    }

    this.server.in(validUserIds).socketsLeave(trimmedRoom);
  }

  private normalizeUserIds(userIds: string | string[]): string[] {
    const userIdList = Array.isArray(userIds) ? userIds : [userIds];
    return userIdList
      .filter((userId): userId is string => typeof userId === 'string')
      .map((userId) => userId.trim())
      .filter(Boolean);
  }
}
