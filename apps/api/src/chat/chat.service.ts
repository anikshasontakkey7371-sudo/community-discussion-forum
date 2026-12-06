import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Prisma, RoomRole, RoomType } from '@prisma/client';
import { buildPaginationMeta } from '../common/dto/pagination.dto';
import { extractMentions } from '../common/utils/mentions.util';
import { slugify, uniqueSlug } from '../common/utils/slug.util';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { RedisService } from '../redis/redis.service';
import {
  CreateDirectRoomDto,
  CreateRoomDto,
  ListMessagesQueryDto,
  SendMessageDto,
} from './dto/chat.dto';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  async listRooms(userId: string) {
    const [rooms, onlineIds] = await Promise.all([
      this.prisma.room.findMany({
        where: {
          OR: [{ type: RoomType.PUBLIC }, { members: { some: { userId } } }],
        },
        orderBy: { updatedAt: 'desc' },
        include: {
          members: {
            include: { user: { select: PUBLIC_USER_SELECT } },
          },
          messages: {
            where: { isDeleted: false },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: { select: PUBLIC_USER_SELECT } },
          },
          _count: { select: { members: true } },
        },
      }),
      this.redis.getOnlineUserIds(),
    ]);

    const onlineSet = new Set(onlineIds);

    const enriched = await Promise.all(
      rooms.map(async (room) => {
        const myMembership = room.members.find((m) => m.userId === userId);
        const unreadCount = myMembership
          ? await this.prisma.message.count({
              where: {
                roomId: room.id,
                isDeleted: false,
                senderId: { not: userId },
                createdAt: { gt: myMembership.lastReadAt },
              },
            })
          : 0;

        const directPartner =
          room.type === RoomType.DIRECT
            ? room.members.find((m) => m.userId !== userId)?.user ?? null
            : null;

        return {
          id: room.id,
          name: directPartner ? directPartner.displayName : room.name,
          slug: room.slug,
          description: room.description,
          type: room.type,
          memberCount: room._count.members,
          isMember: Boolean(myMembership),
          unreadCount,
          lastMessage: room.messages[0] ?? null,
          directPartner: directPartner
            ? { ...directPartner, isOnline: onlineSet.has(directPartner.id) }
            : null,
          members: room.members.map((m) => ({
            ...m.user,
            roomRole: m.role,
            isOnline: onlineSet.has(m.userId),
          })),
          updatedAt: room.updatedAt,
        };
      }),
    );

    return enriched;
  }

  async createRoom(userId: string, dto: CreateRoomDto) {
    const cleanSlug = slugify(dto.name) || uniqueSlug('room');
    const existingSlug = await this.prisma.room.findUnique({ where: { slug: cleanSlug } });
    const slug = existingSlug ? uniqueSlug(dto.name) : cleanSlug;

    const room = await this.prisma.room.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description?.trim(),
        type: dto.type === 'PRIVATE' ? RoomType.PRIVATE : RoomType.PUBLIC,
        createdById: userId,
        members: {
          create: {
            userId,
            role: RoomRole.OWNER,
          },
        },
      },
      include: {
        members: { include: { user: { select: PUBLIC_USER_SELECT } } },
        _count: { select: { members: true } },
      },
    });

    return {
      ...room,
      memberCount: room._count.members,
      isMember: true,
      unreadCount: 0,
    };
  }

  async getOrCreateDirectRoom(userId: string, dto: CreateDirectRoomDto) {
    if (dto.targetUserId === userId) {
      throw new BadRequestException('Cannot create a direct message room with yourself');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: dto.targetUserId },
      select: PUBLIC_USER_SELECT,
    });
    if (!target) {
      throw new NotFoundException('Target user not found');
    }

    const directKey = [userId, dto.targetUserId].sort().join(':');

    let room = await this.prisma.room.findUnique({
      where: { directKey },
      include: {
        members: { include: { user: { select: PUBLIC_USER_SELECT } } },
      },
    });

    if (!room) {
      room = await this.prisma.room.create({
        data: {
          name: `DM: ${target.displayName}`,
          type: RoomType.DIRECT,
          directKey,
          createdById: userId,
          members: {
            create: [
              { userId, role: RoomRole.MEMBER },
              { userId: dto.targetUserId, role: RoomRole.MEMBER },
            ],
          },
        },
        include: {
          members: { include: { user: { select: PUBLIC_USER_SELECT } } },
        },
      });
    }

    const isOnline = await this.redis.isUserOnline(target.id);
    return {
      ...room,
      name: target.displayName,
      isMember: true,
      directPartner: { ...target, isOnline },
    };
  }

  async joinRoom(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.type === RoomType.PRIVATE || room.type === RoomType.DIRECT) {
      const existing = await this.prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId } },
      });
      if (!existing) {
        throw new ForbiddenException('Cannot join a private or direct room without invitation');
      }
      return existing;
    }

    return this.prisma.roomMember.upsert({
      where: { roomId_userId: { roomId, userId } },
      update: {},
      create: { roomId, userId, role: RoomRole.MEMBER },
    });
  }

  async leaveRoom(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.type === RoomType.DIRECT) {
      throw new BadRequestException('Cannot leave a direct message conversation');
    }

    await this.prisma.roomMember.deleteMany({
      where: { roomId, userId },
    });
    return { left: true, roomId };
  }

  async markRoomRead(roomId: string, userId: string) {
    await this.prisma.roomMember.updateMany({
      where: { roomId, userId },
      data: { lastReadAt: new Date() },
    });
    return { success: true };
  }

  async getMessages(roomId: string, userId: string, query: ListMessagesQueryDto) {
    await this.ensureRoomAccess(roomId, userId);

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const skip = (page - 1) * limit;

    const [messages, total] = await Promise.all([
      this.prisma.message.findMany({
        where: { roomId, isDeleted: false },
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { sender: { select: PUBLIC_USER_SELECT } },
      }),
      this.prisma.message.count({ where: { roomId, isDeleted: false } }),
    ]);

    return {
      items: messages.reverse(),
      meta: buildPaginationMeta(page, limit, total),
    };
  }

  async sendMessage(roomId: string, senderId: string, dto: SendMessageDto) {
    const hasContent = Boolean(dto.content?.trim());
    const hasAttachments = Boolean(dto.attachments && dto.attachments.length > 0);
    if (!hasContent && !hasAttachments) {
      throw new BadRequestException('Message content or attachment is required');
    }

    const room = await this.ensureRoomAccess(roomId, senderId);

    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          roomId,
          senderId,
          content: dto.content?.trim() || '',
          attachments: (dto.attachments ?? []) as unknown as Prisma.InputJsonValue,
        },
        include: { sender: { select: PUBLIC_USER_SELECT } },
      }),
      this.prisma.room.update({
        where: { id: roomId },
        data: { updatedAt: new Date() },
      }),
      this.prisma.roomMember.upsert({
        where: { roomId_userId: { roomId, userId: senderId } },
        update: { lastReadAt: new Date() },
        create: { roomId, userId: senderId, role: RoomRole.MEMBER },
      }),
    ]);

    this.realtime.emitToRoom(roomId, 'message:new', message);

    // Send direct message or @mention notifications
    if (room.type === RoomType.DIRECT) {
      const members = await this.prisma.roomMember.findMany({
        where: { roomId, userId: { not: senderId } },
        select: { userId: true },
      });
      for (const m of members) {
        await this.notifications.createAndEmit({
          type: NotificationType.DIRECT_MESSAGE,
          title: `New message from ${message.sender.displayName}`,
          body: message.content || 'Sent an attachment',
          link: `/chat?room=${roomId}`,
          recipientId: m.userId,
          actorId: senderId,
        });
      }
    } else if (message.content) {
      const mentioned = extractMentions(message.content);
      if (mentioned.length > 0) {
        const users = await this.prisma.user.findMany({
          where: { username: { in: mentioned } },
          select: { id: true },
        });
        for (const u of users) {
          if (u.id !== senderId) {
            await this.notifications.createAndEmit({
              type: NotificationType.MENTION,
              title: `${message.sender.displayName} mentioned you in #${room.name}`,
              body: message.content.slice(0, 120),
              link: `/chat?room=${roomId}`,
              recipientId: u.id,
              actorId: senderId,
            });
          }
        }
      }
    }

    return message;
  }

  async getUserRoomIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.roomMember.findMany({
      where: { userId },
      select: { roomId: true },
    });
    return memberships.map((m) => m.roomId);
  }

  async getOnlineUsers() {
    const userIds = await this.redis.getOnlineUserIds();
    return { userIds };
  }

  private async ensureRoomAccess(roomId: string, userId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Chat room not found');

    if (room.type !== RoomType.PUBLIC) {
      const membership = await this.prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId } },
      });
      if (!membership) {
        throw new ForbiddenException('You do not have access to this room');
      }
    }

    return room;
  }
}
