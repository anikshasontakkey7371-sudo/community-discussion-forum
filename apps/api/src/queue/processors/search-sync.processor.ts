import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SearchService } from '../../search/search.service';
import { SEARCH_SYNC_QUEUE, SearchSyncJobData } from '../queue.service';

@Processor(SEARCH_SYNC_QUEUE)
export class SearchSyncProcessor extends WorkerHost {
  private readonly logger = new Logger(SearchSyncProcessor.name);

  constructor(private readonly searchService: SearchService) {
    super();
  }

  async process(job: Job<SearchSyncJobData>) {
    const { entity, action, id } = job.data;

    try {
      if (action === 'delete') {
        await this.searchService.removeDocument(entity, id);
        return;
      }

      switch (entity) {
        case 'post':
          await this.searchService.indexPost(id);
          break;
        case 'comment':
          await this.searchService.indexComment(id);
          break;
        case 'user':
          await this.searchService.indexUser(id);
          break;
        case 'category':
          await this.searchService.indexCategory(id);
          break;
        case 'tag':
          await this.searchService.indexTag(id);
          break;
        default:
          this.logger.warn(`Unknown search sync entity: ${String(entity)}`);
      }
    } catch (err) {
      this.logger.warn(
        `Search sync job skipped (${entity}:${action}:${id}): ${(err as Error).message}`,
      );
    }
  }
}
