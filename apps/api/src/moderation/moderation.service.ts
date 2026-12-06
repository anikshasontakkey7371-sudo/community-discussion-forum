import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FlagStatus,
  FlagTargetType,
  NotificationType,
  Role,
  UserStatus,
} from '@prisma/client';
import { buildPaginationMeta, PaginationDto } from '../common/dto/pagination.dto';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import {
  CreateFlagDto,
  ResolveFlagDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/moderation.dto';

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly queueService: QueueService,
  ) {}

  async createFlag(reporterId: string, dto: CreateFlagDto) {
    if (dto.targetType === FlagTargetType.POST) {
      const post = await this.prisma.post.findUnique({ where: { id: dto.targetId } });
      if (!post || post.isRemoved) throw new NotFoundException('Post not found');
    } else {
      const comment = await this.prisma.comment.findUnique({ where: { id: dto.targetId } });
      if (!comment || comment.isRemoved) throw new NotFoundException('Comment not found');
    }

    const flag = await this.prisma.flag.create({
      data: {
        targetType: dto.targetType,
        reason: dto.reason,
        details: dto.details?.trim(),
        reporterId,
        postId: dto.targetType === FlagTargetType.POST ? dto.targetId : null,
        commentId: dto.targetType === FlagTargetType.COMMENT ? dto.targetId : null,
      },
    });

    return flag;
  }

  async listFlags(pagination: PaginationDto, status?: FlagStatus) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = status ? { status } : {};

    const [items, total] = await Promise.all([
      this.prisma.flag.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          reporter: { select: PUBLIC_USER_SELECT },
          reviewedBy: { select: PUBLIC_USER_SELECT },
          post: {
            select: {
              id: true,
              title: true,
              slug: true,
              content: true,
              isRemoved: true,
              author: { select: PUBLIC_USER_SELECT },
            },
          },
          comment: {
            select: {
              id: true,
              content: true,
              postId: true,
              isRemoved: true,
              author: { select: PUBLIC_USER_SELECT },
            },
          },
        },
      }),
      this.prisma.flag.count({ where }),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async resolveFlag(flagId: string, reviewerId: string, dto: ResolveFlagDto) {
    if (dto.status === FlagStatus.PENDING) {
      throw new BadRequestException('Resolution status must be APPROVED or REJECTED');
    }

    const flag = await this.prisma.flag.findUnique({ where: { id: flagId } });
    if (!flag) throw new NotFoundException('Report not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const resolved = await tx.flag.update({
        where: { id: flagId },
        data: {
          status: dto.status,
          reviewedById: reviewerId,
          reviewedAt: new Date(),
          resolutionNote: dto.resolutionNote?.trim(),
        },
      });

      if (dto.status === FlagStatus.APPROVED && dto.removeContent) {
        if (flag.postId) {
          await tx.post.update({ where: { id: flag.postId }, data: { isRemoved: true } });
        }
        if (flag.commentId) {
          await tx.comment.update({ where: { id: flag.commentId }, data: { isRemoved: true } });
        }
      }

      await tx.moderationLog.create({
        data: {
          action:
            dto.status === FlagStatus.APPROVED
              ? dto.removeContent
                ? 'FLAG_APPROVED_AND_CONTENT_REMOVED'
                : 'FLAG_APPROVED'
              : 'FLAG_REJECTED',
          targetType: flag.targetType,
          targetId: flag.postId || flag.commentId || flag.id,
          details: dto.resolutionNote || `Resolved flag ${flag.id}`,
          actorId: reviewerId,
        },
      });

      return resolved;
    });

    if (dto.status === FlagStatus.APPROVED && dto.removeContent) {
      if (flag.postId) {
        await this.queueService.enqueueSearchSync({
          entity: 'posts',
          action: 'delete',
          id: flag.postId,
        });
      }
      if (flag.commentId) {
        await this.queueService.enqueueSearchSync({
          entity: 'comments',
          action: 'delete',
          id: flag.commentId,
        });
      }
    }

    await this.notifications.createAndEmit({
      type: NotificationType.SYSTEM,
      title: `Your report was ${dto.status.toLowerCase()}`,
      body: dto.resolutionNote || 'Thank you for helping keep NexusForum safe.',
      link: '/notifications',
      recipientId: flag.reporterId,
      actorId: reviewerId,
    });

    return updated;
  }

  async updateUserStatus(targetUserId: string, actorId: string, dto: UpdateUserStatusDto) {
    if (targetUserId === actorId) {
      throw new ForbiddenException('You cannot change your own moderation status');
    }

    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found');

    const suspendedUntil =
      dto.status === UserStatus.SUSPENDED
        ? new Date(Date.now() + (dto.suspendHours ?? 24) * 60 * 60 * 1000)
        : null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: targetUserId },
        data: {
          status: dto.status,
          suspendedUntil,
        },
        select: PUBLIC_USER_SELECT,
      });

      await tx.moderationLog.create({
        data: {
          action: `USER_STATUS_${dto.status}`,
          targetType: 'USER',
          targetId: targetUserId,
          details: dto.reason || `Set user @${user.username} status to ${dto.status}`,
          actorId,
        },
      });

      return u;
    });

    await this.queueService.enqueueSearchSync({
      entity: 'user',
      action: 'upsert',
      id: targetUserId,
    });

    return updated;
  }

  async updateUserRole(targetUserId: string, actorId: string, dto: UpdateUserRoleDto) {
    if (targetUserId === actorId && dto.role !== Role.ADMIN) {
      throw new ForbiddenException('Admins cannot demote themselves');
    }

    const user = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!user) throw new NotFoundException('User not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: targetUserId },
        data: { role: dto.role },
        select: PUBLIC_USER_SELECT,
      });

      await tx.moderationLog.create({
        data: {
          action: `USER_ROLE_${dto.role}`,
          targetType: 'USER',
          targetId: targetUserId,
          details: `Updated @${user.username} role to ${dto.role}`,
          actorId,
        },
      });

      return u;
    });

    return updated;
  }

  async listLogs(pagination: PaginationDto) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 30;
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.moderationLog.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: PUBLIC_USER_SELECT } },
      }),
      this.prisma.moderationLog.count(),
    ]);

    return {
      items,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getAdminStats() {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const fourteenDaysAgo = new Date(Date.now() - 13 * 24 * 60 * 60 * 1000);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      totalPosts,
      totalComments,
      totalMessages,
      activeUsers,
      pendingReports,
      recentPosts,
      recentMessages,
      recentLogs,
      categories,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.post.count({ where: { isRemoved: false } }),
      this.prisma.comment.count({ where: { isRemoved: false } }),
      this.prisma.message.count({ where: { isDeleted: false } }),
      this.prisma.user.count({ where: { lastSeenAt: { gte: sevenDaysAgo } } }),
      this.prisma.flag.count({ where: { status: FlagStatus.PENDING } }),
      this.prisma.post.findMany({
        where: { createdAt: { gte: fourteenDaysAgo }, isRemoved: false },
        select: { createdAt: true },
      }),
      this.prisma.message.findMany({
        where: { createdAt: { gte: fourteenDaysAgo }, isDeleted: false },
        select: { createdAt: true },
      }),
      this.prisma.moderationLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: PUBLIC_USER_SELECT } },
      }),
      this.prisma.category.findMany({
        where: { isArchived: false },
        include: { _count: { select: { posts: { where: { isRemoved: false } } } } },
      }),
    ]);

    // Build 14-day time-series chart points
    const daysMap = new Map<string, { date: string; posts: number; messages: number }>();
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      daysMap.set(key, { date: key, posts: 0, messages: 0 });
    }

    for (const p of recentPosts) {
      const key = p.createdAt.toISOString().slice(0, 10);
      const bucket = daysMap.get(key);
      if (bucket) bucket.posts += 1;
    }

    for (const m of recentMessages) {
      const key = m.createdAt.toISOString().slice(0, 10);
      const bucket = daysMap.get(key);
      if (bucket) bucket.messages += 1;
    }

    return {
      totals: {
        users: totalUsers,
        posts: totalPosts,
        comments: totalComments,
        messages: totalMessages,
        activeUsers,
        pendingReports,
      },
      activitySeries: Array.from(daysMap.values()),
      categoryBreakdown: categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        color: c.color,
        postCount: c._count.posts,
      })),
      recentActivity: recentLogs,
    };
  }
}
