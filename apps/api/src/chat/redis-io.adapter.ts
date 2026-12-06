import { INestApplicationContext, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { ServerOptions } from 'socket.io';

export class RedisIoAdapter extends IoAdapter {
  private readonly logger = new Logger(RedisIoAdapter.name);
  private adapterConstructor: ReturnType<typeof createAdapter> | null = null;

  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  async connectToRedis(): Promise<void> {
    const configService = this.app.get(ConfigService);
    const redisUrl = configService.get<string>('REDIS_URL');
    const pubClient = redisUrl
      ? new Redis(redisUrl, { maxRetriesPerRequest: null })
      : new Redis({
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: Number(configService.get<number>('REDIS_PORT', 6379)),
          password: configService.get<string>('REDIS_PASSWORD') || undefined,
          maxRetriesPerRequest: null,
        });

    const subClient = pubClient.duplicate();

    pubClient.on('error', (err) => this.logger.warn(`Redis pub error: ${err.message}`));
    subClient.on('error', (err) => this.logger.warn(`Redis sub error: ${err.message}`));

    await Promise.all([
      new Promise<void>((resolve) => {
        pubClient.once('ready', () => resolve());
        pubClient.once('error', () => resolve());
      }),
      new Promise<void>((resolve) => {
        subClient.once('ready', () => resolve());
        subClient.once('error', () => resolve());
      }),
    ]);

    if (pubClient.status === 'ready' && subClient.status === 'ready') {
      this.adapterConstructor = createAdapter(pubClient, subClient);
      this.logger.log('Socket.IO Redis adapter connected');
    } else {
      this.logger.warn('Redis unavailable at startup; using default in-memory Socket.IO adapter');
      await pubClient.quit().catch(() => undefined);
      await subClient.quit().catch(() => undefined);
    }
  }

  createIOServer(port: number, options?: ServerOptions) {
    const server = super.createIOServer(port, options);
    if (this.adapterConstructor) {
      server.adapter(this.adapterConstructor);
    }
    return server;
  }
}
