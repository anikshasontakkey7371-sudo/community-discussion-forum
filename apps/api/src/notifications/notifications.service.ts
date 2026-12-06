import { Injectable } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { buildPaginationMeta, PaginationDto } from '../common/dto/pagination.dto';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';

export interface CreateNotificationInput {
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  recipientId: string;
  actorId?: string;
  metadata?: Prisma.InputJsonValue;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async createAndEmit(input: CreateNotificationInput) {
    if (input.actorId && input.actorId === input.recipientId) {
      return null;
    }

    const notification = await this.prisma.notification.create({
      data: {
        type: input.type,
        title: input.title,
        body: input.body,
        link: input.link,
        recipientId: input.recipientId,
        actorId: input.actorId,
        metadata: input.metadata,
      },
      include: {
        actor: { select: PUBLIC_USER_SELECT },
      },
    });

    this.realtime.emitToUser(input.recipientId, 'notification:new', notification);
    return notification;
  }

  async listForUser(userId: string, pagination: PaginationDto, unreadOnly = false) {
    const page = pagination.page ?? 1;
    const limit = pagination.limit ?? 20;
    const skip = (page - 1) * limit;

    const where = {
      recipientId: userId,
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: PUBLIC_USER_SELECT } },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { recipientId: userId, isRead: false } }),
    ]);

    return {
      items,
      unreadCount,
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async getUnreadCount(userId: string) {
    const unreadCount = await this.prisma.notification.count({
      where: { recipientId: userId, isRead: false },
    });
    return { unreadCount };
  }

  async markAsRead(userId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, recipientId: userId },
      data: { isRead: true },
    });
    return { success: true };
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { recipientId: userId, isRead: false },
      data: { isRead: true },
    });
    return { success: true };
  }
}
