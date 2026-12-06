import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  public readonly client: Redis;

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    this.client = redisUrl
      ? new Redis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true })
      : new Redis({
          host: this.configService.get<string>('REDIS_HOST', 'localhost'),
          port: Number(this.configService.get<number>('REDIS_PORT', 6379)),
          password: this.configService.get<string>('REDIS_PASSWORD') || undefined,
          maxRetriesPerRequest: null,
          lazyConnect: true,
        });

    this.client.on('error', (err) => {
      this.logger.warn(`Redis connection error: ${err.message}`);
    });
  }

  createDuplicateClient(): Redis {
    return this.client.duplicate();
  }

  async addSocketPresence(userId: string, socketId: string): Promise<boolean> {
    const key = `presence:sockets:${userId}`;
    try {
      await this.client.sadd(key, socketId);
      await this.client.expire(key, 60 * 60 * 12);
      await this.client.sadd('presence:online_users', userId);
      const count = await this.client.scard(key);
      return count === 1;
    } catch {
      return false;
    }
  }

  async removeSocketPresence(userId: string, socketId: string): Promise<boolean> {
    const key = `presence:sockets:${userId}`;
    try {
      await this.client.srem(key, socketId);
      const remaining = await this.client.scard(key);
      if (remaining === 0) {
        await this.client.srem('presence:online_users', userId);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async getOnlineUserIds(): Promise<string[]> {
    try {
      return await this.client.smembers('presence:online_users');
    } catch {
      return [];
    }
  }

  async isUserOnline(userId: string): Promise<boolean> {
    try {
      const result = await this.client.sismember('presence:online_users', userId);
      return result === 1;
    } catch {
      return false;
    }
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}
