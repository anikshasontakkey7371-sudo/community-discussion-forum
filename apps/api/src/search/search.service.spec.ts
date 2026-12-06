import { ConfigService } from '@nestjs/config';
import { SearchService } from './search.service';

const mockHealth = jest.fn();
const mockCreateIndex = jest.fn();
const mockUpdateSettings = jest.fn();
const mockAddDocuments = jest.fn();
const mockDeleteDocument = jest.fn();
const mockMeiliSearchFn = jest.fn();

jest.mock('meilisearch', () => ({
  MeiliSearch: jest.fn().mockImplementation(() => ({
    health: mockHealth,
    createIndex: mockCreateIndex,
    index: jest.fn().mockImplementation(() => ({
      updateSettings: mockUpdateSettings,
      addDocuments: mockAddDocuments,
      deleteDocument: mockDeleteDocument,
      search: mockMeiliSearchFn,
    })),
  })),
}));

import { MeiliSearch } from 'meilisearch';

describe('SearchService', () => {
  const createMockPrisma = () => ({
    post: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'p1',
          title: 'PostgreSQL Search Guide',
          slug: 'postgres-search-guide',
          content: 'Using fallback search without Meilisearch',
          score: 12,
          commentCount: 3,
          createdAt: new Date('2026-01-01T00:00:00Z'),
          author: { id: 'u1', username: 'alice_dev', displayName: 'Alice' },
          category: { id: 'c1', name: 'Engineering', slug: 'engineering', color: '#6366f1' },
        },
      ]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    comment: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'cm1',
          content: 'Great PostgreSQL fallback tip',
          createdAt: new Date('2026-01-02T00:00:00Z'),
          author: { username: 'devon_k', displayName: 'Devon' },
          post: { id: 'p1', title: 'PostgreSQL Search Guide', slug: 'postgres-search-guide' },
        },
      ]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    user: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'u1',
          username: 'alice_dev',
          displayName: 'Alice',
          bio: 'Engineer',
          avatarUrl: null,
          role: 'MEMBER',
          reputation: 100,
        },
      ]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    category: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'c1', name: 'Engineering', slug: 'engineering', description: 'Tech' },
      ]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    tag: {
      findMany: jest.fn().mockResolvedValue([{ id: 't1', name: 'postgresql', slug: 'postgresql' }]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue(null),
    },
  });

  const createConfigService = (overrides: Record<string, string> = {}) =>
    ({
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key in overrides) return overrides[key];
        return defaultValue;
      }),
    }) as unknown as ConfigService;

  beforeEach(() => {
    jest.clearAllMocks();
    mockHealth.mockResolvedValue({ status: 'available' });
    mockCreateIndex.mockResolvedValue({});
    mockUpdateSettings.mockResolvedValue({});
    mockAddDocuments.mockResolvedValue({});
    mockDeleteDocument.mockResolvedValue({});
    mockMeiliSearchFn.mockResolvedValue({ hits: [{ id: 'p1', title: 'Hit' }], estimatedTotalHits: 1 });
  });

  describe('when Meilisearch is disabled (MEILI_ENABLED=false)', () => {
    it('does not instantiate MeiliSearch client or attempt connections on startup', async () => {
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'false' }),
        prisma as never,
      );

      await service.onModuleInit();

      expect(service.isMeilisearchEnabled()).toBe(false);
      expect(service.isMeilisearchAvailable()).toBe(false);
      expect(MeiliSearch).not.toHaveBeenCalled();
      expect(mockHealth).not.toHaveBeenCalled();
      expect(await service.configureIndexes()).toBe(false);
    });

    it('uses PostgreSQL fallback search across all entity types', async () => {
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'false' }),
        prisma as never,
      );

      const res = await service.search({
        q: 'postgres',
        type: 'all',
        page: 1,
        limit: 10,
      });

      expect(res.engine).toBe('postgres-fallback');
      expect(res.results.posts.total).toBe(1);
      expect(res.results.comments.total).toBe(1);
      expect(res.results.users.total).toBe(1);
      expect(res.results.categories.total).toBe(1);
      expect(res.results.tags.total).toBe(1);
      expect(mockMeiliSearchFn).not.toHaveBeenCalled();
    });

    it('safely skips all indexing operations without errors or DB lookups', async () => {
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'false' }),
        prisma as never,
      );

      await expect(service.indexPost('p1')).resolves.toBeUndefined();
      await expect(service.indexComment('cm1')).resolves.toBeUndefined();
      await expect(service.indexUser('u1')).resolves.toBeUndefined();
      await expect(service.indexCategory('c1')).resolves.toBeUndefined();
      await expect(service.indexTag('t1')).resolves.toBeUndefined();
      await expect(service.removeDocument('posts', 'p1')).resolves.toBeUndefined();

      expect(prisma.post.findUnique).not.toHaveBeenCalled();
      expect(prisma.comment.findUnique).not.toHaveBeenCalled();
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
      expect(prisma.category.findUnique).not.toHaveBeenCalled();
      expect(prisma.tag.findUnique).not.toHaveBeenCalled();
      expect(mockAddDocuments).not.toHaveBeenCalled();
      expect(mockDeleteDocument).not.toHaveBeenCalled();
    });

    it('returns a meaningful disabled response from reindexAll()', async () => {
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'false' }),
        prisma as never,
      );

      const res = await service.reindexAll();

      expect(res).toEqual({
        status: 'disabled',
        engine: 'postgres-fallback',
        message: expect.stringContaining('disabled'),
        indexed: { posts: 0, comments: 0, users: 0, categories: 0, tags: 0 },
      });
    });
  });

  describe('when Meilisearch is enabled but unavailable', () => {
    it('does not fail configureIndexes(), avoids repeated health checks during cooldown, and falls back to PostgreSQL', async () => {
      mockHealth.mockRejectedValue(new Error('connect ECONNREFUSED 127.0.0.1:7700'));
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'true', MEILI_HOST: 'http://localhost:7700' }),
        prisma as never,
      );

      expect(await service.configureIndexes()).toBe(false);
      expect(service.isMeilisearchAvailable()).toBe(false);
      expect(mockHealth).toHaveBeenCalledTimes(1);

      // Search & indexing calls during cooldown should not hammer unreachable Meilisearch
      const searchRes = await service.search({
        q: 'guide',
        type: 'posts',
        category: 'engineering',
        page: 1,
        limit: 10,
      });

      expect(searchRes.engine).toBe('postgres-fallback');
      expect(searchRes.results.posts.total).toBe(1);
      expect(mockHealth).toHaveBeenCalledTimes(1);

      await expect(service.indexPost('p1')).resolves.toBeUndefined();
      await expect(service.indexComment('cm1')).resolves.toBeUndefined();
      await expect(service.removeDocument('posts', 'p1')).resolves.toBeUndefined();
      expect(mockHealth).toHaveBeenCalledTimes(1);

      // Admin reindex forces a fresh check and returns unavailable status cleanly
      const reindexRes = await service.reindexAll();
      expect(reindexRes.status).toBe('unavailable');
      expect(reindexRes.engine).toBe('postgres-fallback');
      expect(mockHealth).toHaveBeenCalledTimes(2);
    });

    it('falls back to PostgreSQL if Meilisearch fails mid-search', async () => {
      mockMeiliSearchFn.mockRejectedValue(new Error('Meilisearch timeout'));
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'true', MEILI_HOST: 'http://localhost:7700' }),
        prisma as never,
      );

      const res = await service.search({ q: 'guide', type: 'posts', page: 1, limit: 10 });

      expect(res.engine).toBe('postgres-fallback');
      expect(service.isMeilisearchAvailable()).toBe(false);
    });
  });

  describe('when Meilisearch is enabled and healthy', () => {
    it('queries Meilisearch and supports reindexAll()', async () => {
      const prisma = createMockPrisma();
      const service = new SearchService(
        createConfigService({ MEILI_ENABLED: 'true', MEILI_HOST: 'http://localhost:7700' }),
        prisma as never,
      );

      const res = await service.search({ q: 'guide', type: 'posts', page: 1, limit: 10 });
      expect(res.engine).toBe('meilisearch');
      expect(mockMeiliSearchFn).toHaveBeenCalledTimes(1);

      const reindexRes = await service.reindexAll();
      expect(reindexRes).toEqual({
        status: 'ok',
        engine: 'meilisearch',
        indexed: { posts: 1, comments: 1, users: 1, categories: 1, tags: 1 },
      });
    });
  });
});
