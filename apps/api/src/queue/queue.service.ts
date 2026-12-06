import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';

export const SEARCH_SYNC_QUEUE = 'search-sync';
export const EMAIL_QUEUE = 'email-jobs';

export type SearchSyncJobData =
  | { entity: 'post' | 'comment' | 'user' | 'category' | 'tag'; action: 'upsert'; id: string }
  | { entity: 'posts' | 'comments' | 'users' | 'categories' | 'tags'; action: 'delete'; id: string };

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);
  private readonly searchEnabled: boolean;

  constructor(
    @InjectQueue(SEARCH_SYNC_QUEUE) private readonly searchQueue: Queue,
    @InjectQueue(EMAIL_QUEUE) private readonly emailQueue: Queue,
    private readonly configService: ConfigService,
  ) {
    const enabledRaw = this.configService.get<string>('MEILI_ENABLED', 'true');
    const host = (this.configService.get<string>('MEILI_HOST', 'http://localhost:7700') ?? '').trim();
    this.searchEnabled =
      !['false', '0', 'no', 'off'].includes(String(enabledRaw).trim().toLowerCase()) &&
      host.length > 0;
  }

  async enqueueSearchSync(data: SearchSyncJobData) {
    if (!this.searchEnabled) {
      return;
    }

    try {
      await this.searchQueue.add(`${data.entity}:${data.action}`, data, {
        removeOnComplete: 100,
        removeOnFail: 50,
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
      });
    } catch (err) {
      this.logger.warn(`Could not enqueue search sync job: ${(err as Error).message}`);
    }
  }

  async enqueuePasswordResetEmail(email: string, resetToken: string, resetUrl: string) {
    try {
      await this.emailQueue.add(
        'password-reset',
        { email, resetToken, resetUrl },
        { removeOnComplete: 50, attempts: 3 },
      );
    } catch (err) {
      this.logger.warn(`Could not enqueue password reset email: ${(err as Error).message}`);
    }
  }
}
