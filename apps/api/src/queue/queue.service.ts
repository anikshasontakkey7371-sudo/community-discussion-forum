import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';

export const SEARCH_SYNC_QUEUE = 'search-sync';
export const EMAIL_QUEUE = 'email-jobs';

export type SearchSyncJobData =
  | { entity: 'post' | 'comment' | 'user' | 'category' | 'tag'; action: 'upsert'; id: string }
  | { entity: 'posts' | 'comments' | 'users' | 'categories' | 'tags'; action: 'delete'; id: string };

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);

  constructor(
    @InjectQueue(SEARCH_SYNC_QUEUE) private readonly searchQueue: Queue,
    @InjectQueue(EMAIL_QUEUE) private readonly emailQueue: Queue,
  ) {}

  async enqueueSearchSync(data: SearchSyncJobData) {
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
