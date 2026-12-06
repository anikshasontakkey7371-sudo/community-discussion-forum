import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { buildPaginationMeta } from '../common/dto/pagination.dto';
import { slugify, uniqueSlug } from '../common/utils/slug.util';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { CreatePostDto, ListPostsQueryDto, UpdatePostDto } from './dto/post.dto';

export function computeTrendingScore(score: number, commentCount: number, createdAt: Date): number {
  const ageHours = Math.max(0, (Date.now() - createdAt.getTime()) / (1000 * 60 * 60));
  return Number(((score * 2 + commentCount * 3 + 10) / Math.pow(ageHours + 2, 1.25) * 10).toFixed(2));
}

@Injectable()
export class PostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
  ) {}

  async list(query: ListPostsQueryDto, currentUserId?: string) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const where: Prisma.PostWhereInput = {
      isRemoved: false,
      ...(query.category ? { category: { slug: query.category } } : {}),
      ...(query.tag ? { tags: { some: { tag: { slug: query.tag.toLowerCase() } } } } : {}),
      ...(query.author ? { author: { username: query.author.toLowerCase() } } : {}),
    };

    const orderBy: Prisma.PostOrderByWithRelationInput[] =
      query.sort === 'newest'
        ? [{ isPinned: 'desc' }, { createdAt: 'desc' }]
        : query.sort === 'popular'
          ? [{ isPinned: 'desc' }, { score: 'desc' }, { commentCount: 'desc' }]
          : [{ isPinned: 'desc' }, { trendingScore: 'desc' }, { createdAt: 'desc' }];

    const [posts, total] = await Promise.all([
      this.prisma.post.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          author: { select: PUBLIC_USER_SELECT },
          category: { select: { id: true, name: true, slug: true, color: true, icon: true } },
          tags: { include: { tag: true } },
        },
      }),
      this.prisma.post.count({ where }),
    ]);

    const enriched = await this.attachUserState(posts, currentUserId);

    return {
      items: enriched,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async findOne(idOrSlug: string, currentUserId?: string) {
    const post = await this.prisma.post.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        isRemoved: false,
      },
      include: {
        author: { select: PUBLIC_USER_SELECT },
        category: { select: { id: true, name: true, slug: true, color: true, icon: true } },
        tags: { include: { tag: true } },
      },
    });

    if (!post) {
      throw new NotFoundException('Discussion post not found');
    }

    await this.prisma.post
      .update({
        where: { id: post.id },
        data: { viewCount: { increment: 1 } },
      })
      .catch(() => undefined);

    const [enriched] = await this.attachUserState([post], currentUserId);
    return enriched;
  }

  async create(userId: string, dto: CreatePostDto) {
    const category = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category || category.isArchived) {
      throw new BadRequestException('Selected category does not exist or is archived');
    }

    const tagIds = await this.resolveTagIds(dto.tags);
    const now = new Date();

    const post = await this.prisma.post.create({
      data: {
        title: dto.title.trim(),
        slug: uniqueSlug(dto.title),
        content: dto.content.trim(),
        attachments: (dto.attachments ?? []) as unknown as Prisma.InputJsonValue,
        authorId: userId,
        categoryId: dto.categoryId,
        trendingScore: computeTrendingScore(0, 0, now),
        tags: {
          create: tagIds.map((tagId) => ({ tagId })),
        },
      },
      include: {
        author: { select: PUBLIC_USER_SELECT },
        category: { select: { id: true, name: true, slug: true, color: true, icon: true } },
        tags: { include: { tag: true } },
      },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'post',
      action: 'upsert',
      id: post.id,
    });

    return {
      ...post,
      tags: post.tags.map((pt) => pt.tag),
      userVote: 0,
      isBookmarked: false,
    };
  }

  async update(
    postId: string,
    user: { id: string; role: Role },
    dto: UpdatePostDto,
  ) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.isRemoved) {
      throw new NotFoundException('Post not found');
    }

    const isPrivileged = user.role === Role.ADMIN || user.role === Role.MODERATOR;
    if (post.authorId !== user.id && !isPrivileged) {
      throw new ForbiddenException('You can only edit your own posts');
    }

    if (dto.categoryId) {
      const cat = await this.prisma.category.findUnique({ where: { id: dto.categoryId } });
      if (!cat || cat.isArchived) {
        throw new BadRequestException('Invalid category');
      }
    }

    const tagIds = dto.tags ? await this.resolveTagIds(dto.tags) : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (tagIds !== undefined) {
        await tx.postTag.deleteMany({ where: { postId } });
      }

      return tx.post.update({
        where: { id: postId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.attachments !== undefined
            ? { attachments: dto.attachments as unknown as Prisma.InputJsonValue }
            : {}),
          ...(tagIds !== undefined
            ? { tags: { create: tagIds.map((tagId) => ({ tagId })) } }
            : {}),
        },
        include: {
          author: { select: PUBLIC_USER_SELECT },
          category: { select: { id: true, name: true, slug: true, color: true, icon: true } },
          tags: { include: { tag: true } },
        },
      });
    });

    await this.queueService.enqueueSearchSync({
      entity: 'post',
      action: 'upsert',
      id: updated.id,
    });

    return {
      ...updated,
      tags: updated.tags.map((pt) => pt.tag),
    };
  }

  async remove(postId: string, user: { id: string; role: Role }) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.isRemoved) {
      throw new NotFoundException('Post not found');
    }

    const isPrivileged = user.role === Role.ADMIN || user.role === Role.MODERATOR;
    if (post.authorId !== user.id && !isPrivileged) {
      throw new ForbiddenException('You can only delete your own posts');
    }

    await this.prisma.post.update({
      where: { id: postId },
      data: { isRemoved: true },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'posts',
      action: 'delete',
      id: postId,
    });

    return { deleted: true, id: postId };
  }

  async toggleBookmark(postId: string, userId: string) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.isRemoved) {
      throw new NotFoundException('Post not found');
    }

    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_postId: { userId, postId } },
    });

    if (existing) {
      await this.prisma.bookmark.delete({ where: { id: existing.id } });
      return { bookmarked: false };
    }

    await this.prisma.bookmark.create({ data: { userId, postId } });
    return { bookmarked: true };
  }

  private async resolveTagIds(rawTags?: string[]): Promise<string[]> {
    if (!rawTags || rawTags.length === 0) return [];
    const cleaned = Array.from(
      new Set(
        rawTags
          .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
          .filter((t) => t.length >= 2 && t.length <= 32),
      ),
    ).slice(0, 5);

    const ids: string[] = [];
    for (const name of cleaned) {
      const slug = slugify(name);
      if (!slug) continue;
      const tag = await this.prisma.tag.upsert({
        where: { slug },
        update: {},
        create: { name, slug },
      });
      ids.push(tag.id);
      await this.queueService.enqueueSearchSync({ entity: 'tag', action: 'upsert', id: tag.id });
    }
    return ids;
  }

  private async attachUserState<
    T extends {
      id: string;
      tags: Array<{ tag: { id: string; name: string; slug: string } }>;
    },
  >(posts: T[], currentUserId?: string) {
    if (posts.length === 0) return [];

    let voteMap = new Map<string, number>();
    let bookmarkSet = new Set<string>();

    if (currentUserId) {
      const postIds = posts.map((p) => p.id);
      const [votes, bookmarks] = await Promise.all([
        this.prisma.vote.findMany({
          where: { userId: currentUserId, postId: { in: postIds } },
          select: { postId: true, value: true },
        }),
        this.prisma.bookmark.findMany({
          where: { userId: currentUserId, postId: { in: postIds } },
          select: { postId: true },
        }),
      ]);

      voteMap = new Map(votes.filter((v) => v.postId).map((v) => [v.postId!, v.value]));
      bookmarkSet = new Set(bookmarks.map((b) => b.postId));
    }

    return posts.map((p) => ({
      ...p,
      tags: p.tags.map((pt) => pt.tag),
      userVote: voteMap.get(p.id) ?? 0,
      isBookmarked: bookmarkSet.has(p.id),
    }));
  }
}
