import { Injectable, NotFoundException } from '@nestjs/common';
import { buildPaginationMeta, PaginationDto } from '../common/dto/pagination.dto';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { RedisService } from '../redis/redis.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly queueService: QueueService,
  ) {}

  async listUsers(pagination: PaginationDto, query?: string) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = query
      ? {
          OR: [
            { username: { contains: query, mode: 'insensitive' as const } },
            { displayName: { contains: query, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [items, total, onlineIds] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ reputation: 'desc' }, { createdAt: 'desc' }],
        select: {
          ...PUBLIC_USER_SELECT,
          _count: {
            select: {
              posts: { where: { isRemoved: false } },
              comments: { where: { isRemoved: false } },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
      this.redis.getOnlineUserIds(),
    ]);

    const onlineSet = new Set(onlineIds);
    return {
      items: items.map((u) => ({ ...u, isOnline: onlineSet.has(u.id) })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getProfileByUsername(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        ...PUBLIC_USER_SELECT,
        _count: {
          select: {
            posts: { where: { isRemoved: false } },
            comments: { where: { isRemoved: false } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException(`User @${username} not found`);
    }

    const [posts, comments, isOnline] = await Promise.all([
      this.prisma.post.findMany({
        where: { authorId: user.id, isRemoved: false },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          category: { select: { id: true, name: true, slug: true, color: true } },
          tags: { include: { tag: true } },
        },
      }),
      this.prisma.comment.findMany({
        where: { authorId: user.id, isRemoved: false },
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          post: { select: { id: true, title: true, slug: true } },
        },
      }),
      this.redis.isUserOnline(user.id),
    ]);

    return {
      ...user,
      isOnline,
      posts: posts.map((p) => ({
        ...p,
        tags: p.tags.map((pt) => pt.tag),
      })),
      comments,
    };
  }

  async updateOwnProfile(userId: string, dto: UpdateProfileDto) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.displayName !== undefined ? { displayName: dto.displayName.trim() } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio.trim() } : {}),
        ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl.trim() || null } : {}),
      },
      select: PUBLIC_USER_SELECT,
    });

    await this.queueService.enqueueSearchSync({
      entity: 'user',
      action: 'upsert',
      id: updated.id,
    });

    return updated;
  }

  async getMyBookmarks(userId: string, pagination: PaginationDto) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;
    const skip = (page - 1) * limit;

    const [bookmarks, total] = await Promise.all([
      this.prisma.bookmark.findMany({
        where: { userId, post: { isRemoved: false } },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          post: {
            include: {
              author: { select: PUBLIC_USER_SELECT },
              category: { select: { id: true, name: true, slug: true, color: true } },
              tags: { include: { tag: true } },
            },
          },
        },
      }),
      this.prisma.bookmark.count({ where: { userId, post: { isRemoved: false } } }),
    ]);

    return {
      items: bookmarks.map((b) => ({
        ...b.post,
        tags: b.post.tags.map((pt) => pt.tag),
        isBookmarked: true,
      })),
      meta: buildPaginationMeta(page, limit, total),
    };
  }
}
