import { registerAs } from '@nestjs/config';

export const RABBITMQ_TOPOLOGY = {
  EXCHANGES: {
    NOTIFICATION_EVENTS: 'notification.events',
    REALTIME_EVENTS: 'realtime.events',
  },
} as const;

function resolveRabbitmqUrl(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const rawUrl = process.env.RABBITMQ_URL;

  if (isProd && !rawUrl) {
    throw new Error('RABBITMQ_URL is required in production');
  }

  const baseUrl = rawUrl || 'amqp://nanobox:nanobox_secret@localhost:5672';
  const hostOverride = process.env.RABBITMQ_HOST?.trim();
  if (!hostOverride) {
    return baseUrl;
  }

  const parsed = new URL(baseUrl);
  parsed.hostname = hostOverride;
  if (parsed.hostname !== hostOverride.toLowerCase()) {
    throw new Error(`Invalid RABBITMQ_HOST: "${hostOverride}"`);
  }
  return parsed.toString();
}

export const rabbitmqConfig = registerAs('rabbitmq', () => ({
  url: resolveRabbitmqUrl(),
  prefetchCount: parseInt(process.env.RABBITMQ_PREFETCH || '10', 10),
}));
