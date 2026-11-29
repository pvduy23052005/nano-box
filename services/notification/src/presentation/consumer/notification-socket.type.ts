export const NOTIFICATION_SOCKET_EVENTS = {
  RECEIVE_NOTIFICATION: 'receive:notification',
} as const;

export enum RealtimeEventType {
  EMIT = 'emit',
}

export interface RealtimeEmitEventPayload<TPayload = unknown> {
  type: RealtimeEventType.EMIT;
  userIds: string[];
  event: string;
  payload: TPayload;
}
