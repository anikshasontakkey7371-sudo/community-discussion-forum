import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SearchModule } from '../search/search.module';
import { EmailProcessor } from './processors/email.processor';
import { SearchSyncProcessor } from './processors/search-sync.processor';
import { EMAIL_QUEUE, QueueService, SEARCH_SYNC_QUEUE } from './queue.service';

@Global()
@Module({
  imports: [
    SearchModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.get<string>('REDIS_HOST', 'localhost'),
          port: Number(config.get<number>('REDIS_PORT', 6379)),
          password: config.get<string>('REDIS_PASSWORD') || undefined,
          maxRetriesPerRequest: null,
        },
      }),
    }),
    BullModule.registerQueue({ name: SEARCH_SYNC_QUEUE }, { name: EMAIL_QUEUE }),
  ],
  providers: [QueueService, SearchSyncProcessor, EmailProcessor],
  exports: [QueueService],
})
export class QueueModule {}
