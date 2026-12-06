import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MeiliSearch } from 'meilisearch';
import { PrismaService } from '../prisma/prisma.service';
import { SearchQueryDto } from './dto/search-query.dto';

export type SearchIndexName = 'posts' | 'comments' | 'users' | 'categories' | 'tags';

@Injectable()
export class SearchService implements OnModuleInit {
  private readonly logger = new Logger(SearchService.name);
  private readonly enabled: boolean;
  private readonly client: MeiliSearch | null;
  private readonly retryCooldownMs = 30_000;

  private available = false;
  private lastCheckAt = 0;
  private indexesConfigured = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const enabledRaw = this.configService.get<string>('MEILI_ENABLED', 'true');
    const host = (this.configService.get<string>('MEILI_HOST', 'http://localhost:7700') ?? '').trim();
    const isDisabledFlag = ['false', '0', 'no', 'off'].includes(
      String(enabledRaw).trim().toLowerCase(),
    );

    this.enabled = !isDisabledFlag && host.length > 0;
    this.client = this.enabled
      ? new MeiliSearch({
          host,
          apiKey: this.configService.get<string>('MEILI_MASTER_KEY', ''),
        })
      : null;
  }

  isMeilisearchEnabled(): boolean {
    return this.enabled;
  }

  isMeilisearchAvailable(): boolean {
    return this.enabled && this.available;
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.log(
        'Meilisearch is disabled (MEILI_ENABLED=false). Using PostgreSQL fallback search.',
      );
      return;
    }

    if (process.env.NODE_ENV === 'test') return;

    await this.configureIndexes();
  }

  private markUnavailable(reason?: unknown) {
    const wasAvailable = this.available;
    this.available = false;
    this.lastCheckAt = Date.now();
    const message = reason instanceof Error ? reason.message : String(reason ?? 'unreachable');

    if (wasAvailable || this.indexesConfigured === false) {
      this.logger.warn(
        `Meilisearch is unavailable (${message}). Using PostgreSQL fallback search.`,
      );
    }
  }

  private async ensureAvailable(forceCheck = false): Promise<boolean> {
    if (!this.enabled || !this.client) {
      return false;
    }

    if (this.available && !forceCheck) {
      return true;
    }

    if (!forceCheck && this.lastCheckAt > 0 && Date.now() - this.lastCheckAt < this.retryCooldownMs) {
      return false;
    }

    this.lastCheckAt = Date.now();
    try {
      await this.client.health();
      this.available = true;
      return true;
    } catch (err) {
      this.markUnavailable(err);
      return false;
    }
  }

  private async canUseMeilisearch(): Promise<boolean> {
    const healthy = await this.ensureAvailable(false);
    if (!healthy) {
      return false;
    }

    if (!this.indexesConfigured) {
      await this.configureIndexes();
    }

    return this.available;
  }

  async configureIndexes(): Promise<boolean> {
    if (!this.enabled || !this.client) {
      return false;
    }

    const healthy = await this.ensureAvailable(true);
    if (!healthy) {
      return false;
    }

    try {
      await Promise.all([
        this.client.createIndex('posts', { primaryKey: 'id' }).catch(() => undefined),
        this.client.createIndex('comments', { primaryKey: 'id' }).catch(() => undefined),
        this.client.createIndex('users', { primaryKey: 'id' }).catch(() => undefined),
        this.client.createIndex('categories', { primaryKey: 'id' }).catch(() => undefined),
        this.client.createIndex('tags', { primaryKey: 'id' }).catch(() => undefined),
      ]);

      await this.client.index('posts').updateSettings({
        searchableAttributes: ['title', 'content', 'categoryName', 'tags', 'authorUsername'],
        filterableAttributes: ['categorySlug', 'isRemoved', 'authorId'],
        sortableAttributes: ['createdAt', 'score'],
      });

      await this.client.index('comments').updateSettings({
        searchableAttributes: ['content', 'authorUsername', 'postTitle'],
        filterableAttributes: ['postId', 'isRemoved'],
      });

      await this.client.index('users').updateSettings({
        searchableAttributes: ['username', 'displayName', 'bio'],
        filterableAttributes: ['role', 'status'],
      });

      await this.client.index('categories').updateSettings({
        searchableAttributes: ['name', 'description', 'slug'],
        filterableAttributes: ['isArchived'],
      });

      await this.client.index('tags').updateSettings({
        searchableAttributes: ['name', 'slug'],
      });

      this.indexesConfigured = true;
      return true;
    } catch (err) {
      this.markUnavailable(err);
      return false;
    }
  }

  async indexPost(postId: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      const post = await this.prisma.post.findUnique({
        where: { id: postId },
        include: {
          author: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
          category: { select: { id: true, name: true, slug: true, color: true } },
          tags: { include: { tag: true } },
        },
      });
      if (!post) return;
      if (post.isRemoved) {
        await this.removeDocument('posts', post.id);
        return;
      }

      await this.client.index('posts').addDocuments([
        {
          id: post.id,
          title: post.title,
          slug: post.slug,
          content: post.content,
          score: post.score,
          commentCount: post.commentCount,
          categoryId: post.category.id,
          categoryName: post.category.name,
          categorySlug: post.category.slug,
          categoryColor: post.category.color,
          authorId: post.author.id,
          authorUsername: post.author.username,
          authorDisplayName: post.author.displayName,
          tags: post.tags.map((pt) => pt.tag.name),
          isRemoved: post.isRemoved,
          createdAt: post.createdAt.toISOString(),
        },
      ]);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed indexing post ${postId}: ${(err as Error).message}`);
    }
  }

  async indexComment(commentId: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      const comment = await this.prisma.comment.findUnique({
        where: { id: commentId },
        include: {
          author: { select: { id: true, username: true, displayName: true } },
          post: { select: { id: true, title: true, slug: true } },
        },
      });
      if (!comment) return;
      if (comment.isRemoved) {
        await this.removeDocument('comments', comment.id);
        return;
      }

      await this.client.index('comments').addDocuments([
        {
          id: comment.id,
          content: comment.content,
          postId: comment.postId,
          postTitle: comment.post.title,
          postSlug: comment.post.slug,
          authorId: comment.author.id,
          authorUsername: comment.author.username,
          authorDisplayName: comment.author.displayName,
          isRemoved: comment.isRemoved,
          createdAt: comment.createdAt.toISOString(),
        },
      ]);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed indexing comment ${commentId}: ${(err as Error).message}`);
    }
  }

  async indexUser(userId: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          username: true,
          displayName: true,
          bio: true,
          avatarUrl: true,
          role: true,
          status: true,
          reputation: true,
        },
      });
      if (!user) return;
      await this.client.index('users').addDocuments([user]);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed indexing user ${userId}: ${(err as Error).message}`);
    }
  }

  async indexCategory(categoryId: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      const cat = await this.prisma.category.findUnique({ where: { id: categoryId } });
      if (!cat) return;
      await this.client.index('categories').addDocuments([cat]);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed indexing category ${categoryId}: ${(err as Error).message}`);
    }
  }

  async indexTag(tagId: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      const tag = await this.prisma.tag.findUnique({ where: { id: tagId } });
      if (!tag) return;
      await this.client.index('tags').addDocuments([tag]);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed indexing tag ${tagId}: ${(err as Error).message}`);
    }
  }

  async removeDocument(index: SearchIndexName, id: string) {
    if (!(await this.canUseMeilisearch()) || !this.client) return;

    try {
      await this.client.index(index).deleteDocument(id);
    } catch (err) {
      this.markUnavailable(err);
      this.logger.warn(`Failed removing ${index}:${id}: ${(err as Error).message}`);
    }
  }

  async reindexAll() {
    if (!this.enabled) {
      return {
        status: 'disabled',
        engine: 'postgres-fallback',
        message:
          'Meilisearch is disabled (MEILI_ENABLED=false). PostgreSQL fallback search is active and requires no reindexing.',
        indexed: {
          posts: 0,
          comments: 0,
          users: 0,
          categories: 0,
          tags: 0,
        },
      };
    }

    const configured = await this.configureIndexes();
    if (!configured) {
      return {
        status: 'unavailable',
        engine: 'postgres-fallback',
        message:
          'Meilisearch is currently unavailable. PostgreSQL fallback search remains active.',
        indexed: {
          posts: 0,
          comments: 0,
          users: 0,
          categories: 0,
          tags: 0,
        },
      };
    }

    const [posts, comments, users, categories, tags] = await Promise.all([
      this.prisma.post.findMany({ where: { isRemoved: false }, select: { id: true } }),
      this.prisma.comment.findMany({ where: { isRemoved: false }, select: { id: true } }),
      this.prisma.user.findMany({ select: { id: true } }),
      this.prisma.category.findMany({ select: { id: true } }),
      this.prisma.tag.findMany({ select: { id: true } }),
    ]);

    await Promise.all([
      ...posts.map((p) => this.indexPost(p.id)),
      ...comments.map((c) => this.indexComment(c.id)),
      ...users.map((u) => this.indexUser(u.id)),
      ...categories.map((c) => this.indexCategory(c.id)),
      ...tags.map((t) => this.indexTag(t.id)),
    ]);

    return {
      status: this.available ? 'ok' : 'unavailable',
      engine: this.available ? 'meilisearch' : 'postgres-fallback',
      indexed: {
        posts: posts.length,
        comments: comments.length,
        users: users.length,
        categories: categories.length,
        tags: tags.length,
      },
    };
  }

  async search(query: SearchQueryDto) {
    const q = (query.q || '').trim();
    const type = query.type || 'all';
    const page = query.page || 1;
    const limit = query.limit || 20;
    const offset = (page - 1) * limit;

    if (!(await this.canUseMeilisearch()) || !this.client) {
      return this.fallbackDatabaseSearch(q, type, query.category, page, limit);
    }

    try {
      const targets: SearchIndexName[] =
        type === 'all' ? ['posts', 'comments', 'users', 'categories', 'tags'] : [type];

      const perIndexLimit = type === 'all' ? Math.min(limit, 6) : limit;
      const perIndexOffset = type === 'all' ? 0 : offset;

      const client = this.client;
      const results = await Promise.all(
        targets.map(async (indexName) => {
          const filter: string[] = [];
          if (indexName === 'posts') {
            filter.push('isRemoved = false');
            if (query.category) filter.push(`categorySlug = "${query.category}"`);
          }
          if (indexName === 'comments') {
            filter.push('isRemoved = false');
          }
          const res = await client.index(indexName).search(q, {
            limit: perIndexLimit,
            offset: perIndexOffset,
            filter: filter.length > 0 ? filter.join(' AND ') : undefined,
          });
          return [
            indexName,
            {
              hits: res.hits,
              total: res.estimatedTotalHits ?? res.hits.length,
            },
          ] as const;
        }),
      );

      return {
        engine: 'meilisearch',
        query: q,
        type,
        page,
        limit,
        results: Object.fromEntries(results),
      };
    } catch (err) {
      this.markUnavailable(err);
      return this.fallbackDatabaseSearch(q, type, query.category, page, limit);
    }
  }

  private async fallbackDatabaseSearch(
    q: string,
    type: string,
    categorySlug: string | undefined,
    page: number,
    limit: number,
  ) {
    const take = type === 'all' ? Math.min(limit, 6) : limit;
    const skip = type === 'all' ? 0 : (page - 1) * limit;
    const results: Record<string, { hits: unknown[]; total: number }> = {};

    if (type === 'all' || type === 'posts') {
      const where = {
        isRemoved: false,
        ...(categorySlug ? { category: { slug: categorySlug } } : {}),
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' as const } },
                { content: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      };
      const [items, total] = await Promise.all([
        this.prisma.post.findMany({
          where,
          take,
          skip,
          orderBy: { createdAt: 'desc' },
          include: {
            author: { select: { id: true, username: true, displayName: true } },
            category: { select: { id: true, name: true, slug: true, color: true } },
          },
        }),
        this.prisma.post.count({ where }),
      ]);
      results.posts = {
        hits: items.map((p) => ({
          id: p.id,
          title: p.title,
          slug: p.slug,
          content: p.content,
          score: p.score,
          commentCount: p.commentCount,
          categoryName: p.category.name,
          categorySlug: p.category.slug,
          categoryColor: p.category.color,
          authorUsername: p.author.username,
          authorDisplayName: p.author.displayName,
          createdAt: p.createdAt,
        })),
        total,
      };
    }

    if (type === 'all' || type === 'comments') {
      const where = {
        isRemoved: false,
        ...(q ? { content: { contains: q, mode: 'insensitive' as const } } : {}),
      };
      const [items, total] = await Promise.all([
        this.prisma.comment.findMany({
          where,
          take,
          skip,
          orderBy: { createdAt: 'desc' },
          include: {
            author: { select: { username: true, displayName: true } },
            post: { select: { id: true, title: true, slug: true } },
          },
        }),
        this.prisma.comment.count({ where }),
      ]);
      results.comments = {
        hits: items.map((c) => ({
          id: c.id,
          content: c.content,
          postId: c.post.id,
          postTitle: c.post.title,
          authorUsername: c.author.username,
          authorDisplayName: c.author.displayName,
          createdAt: c.createdAt,
        })),
        total,
      };
    }

    if (type === 'all' || type === 'users') {
      const where = q
        ? {
            OR: [
              { username: { contains: q, mode: 'insensitive' as const } },
              { displayName: { contains: q, mode: 'insensitive' as const } },
              { bio: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        this.prisma.user.findMany({
          where,
          take,
          skip,
          select: {
            id: true,
            username: true,
            displayName: true,
            bio: true,
            avatarUrl: true,
            role: true,
            reputation: true,
          },
        }),
        this.prisma.user.count({ where }),
      ]);
      results.users = { hits: items, total };
    }

    if (type === 'all' || type === 'categories') {
      const where = q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' as const } },
              { description: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {};
      const [items, total] = await Promise.all([
        this.prisma.category.findMany({ where, take, skip }),
        this.prisma.category.count({ where }),
      ]);
      results.categories = { hits: items, total };
    }

    if (type === 'all' || type === 'tags') {
      const where = q ? { name: { contains: q, mode: 'insensitive' as const } } : {};
      const [items, total] = await Promise.all([
        this.prisma.tag.findMany({ where, take, skip }),
        this.prisma.tag.count({ where }),
      ]);
      results.tags = { hits: items, total };
    }

    return {
      engine: 'postgres-fallback',
      query: q,
      type,
      page,
      limit,
      results,
    };
  }
}
