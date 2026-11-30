export enum RealtimeEventType {
  EMIT = 'emit',
  SOCKETS_LEAVE = 'sockets_leave',
}

export type RealtimeEventMessage =
  | {
      type: RealtimeEventType.EMIT;
      userIds: string[];
      event: string;
      payload: unknown;
    }
  | {
      type: RealtimeEventType.SOCKETS_LEAVE;
      userIds: string[];
      leaveRoomId: string;
    };
