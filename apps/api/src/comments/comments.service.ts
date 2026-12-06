import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { NotificationType, Role } from '@prisma/client';
import { extractMentions } from '../common/utils/mentions.util';
import { PUBLIC_USER_SELECT } from '../common/utils/user-select';
import { NotificationsService } from '../notifications/notifications.service';
import { computeTrendingScore } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { CreateCommentDto, UpdateCommentDto } from './dto/comment.dto';

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly queueService: QueueService,
  ) {}

  async listByPost(postId: string, currentUserId?: string) {
    const comments = await this.prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: PUBLIC_USER_SELECT },
      },
    });

    let voteMap = new Map<string, number>();
    if (currentUserId && comments.length > 0) {
      const votes = await this.prisma.vote.findMany({
        where: { userId: currentUserId, commentId: { in: comments.map((c) => c.id) } },
        select: { commentId: true, value: true },
      });
      voteMap = new Map(votes.filter((v) => v.commentId).map((v) => [v.commentId!, v.value]));
    }

    type CommentNode = (typeof comments)[number] & {
      userVote: number;
      replies: CommentNode[];
    };

    const nodeMap = new Map<string, CommentNode>();
    const roots: CommentNode[] = [];

    for (const c of comments) {
      nodeMap.set(c.id, {
        ...c,
        content: c.isRemoved ? '[This comment was removed]' : c.content,
        userVote: voteMap.get(c.id) ?? 0,
        replies: [],
      });
    }

    for (const node of nodeMap.values()) {
      if (node.parentId && nodeMap.has(node.parentId)) {
        nodeMap.get(node.parentId)!.replies.push(node);
      } else {
        roots.push(node);
      }
    }

    return roots;
  }

  async create(
    postId: string,
    actor: { id: string; username: string; displayName: string },
    dto: CreateCommentDto,
  ) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.isRemoved) {
      throw new NotFoundException('Post not found');
    }
    if (post.isLocked) {
      throw new ForbiddenException('This discussion is locked');
    }

    let parentComment: { id: string; authorId: string } | null = null;
    if (dto.parentId) {
      parentComment = await this.prisma.comment.findUnique({
        where: { id: dto.parentId },
        select: { id: true, authorId: true, postId: true },
      });
      if (!parentComment) {
        throw new BadRequestException('Parent comment not found');
      }
    }

    const comment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: {
          content: dto.content.trim(),
          authorId: actor.id,
          postId,
          parentId: dto.parentId ?? null,
        },
        include: {
          author: { select: PUBLIC_USER_SELECT },
        },
      });

      const newCount = post.commentCount + 1;
      await tx.post.update({
        where: { id: postId },
        data: {
          commentCount: newCount,
          trendingScore: computeTrendingScore(post.score, newCount, post.createdAt),
        },
      });

      return created;
    });

    await this.queueService.enqueueSearchSync({
      entity: 'comment',
      action: 'upsert',
      id: comment.id,
    });

    // Notify post author & parent comment author
    const notifiedUserIds = new Set<string>();

    if (parentComment && parentComment.authorId !== actor.id) {
      notifiedUserIds.add(parentComment.authorId);
      await this.notificationsService.createAndEmit({
        type: NotificationType.REPLY,
        title: `${actor.displayName} replied to your comment`,
        body: dto.content.slice(0, 120),
        link: `/posts/${post.id}`,
        recipientId: parentComment.authorId,
        actorId: actor.id,
      });
    } else if (post.authorId !== actor.id) {
      notifiedUserIds.add(post.authorId);
      await this.notificationsService.createAndEmit({
        type: NotificationType.REPLY,
        title: `${actor.displayName} commented on "${post.title.slice(0, 40)}"`,
        body: dto.content.slice(0, 120),
        link: `/posts/${post.id}`,
        recipientId: post.authorId,
        actorId: actor.id,
      });
    }

    // Parse @username mentions and notify mentioned users
    const mentionedUsernames = extractMentions(dto.content);
    if (mentionedUsernames.length > 0) {
      const mentionedUsers = await this.prisma.user.findMany({
        where: { username: { in: mentionedUsernames } },
        select: { id: true },
      });

      for (const u of mentionedUsers) {
        if (u.id !== actor.id && !notifiedUserIds.has(u.id)) {
          notifiedUserIds.add(u.id);
          await this.notificationsService.createAndEmit({
            type: NotificationType.MENTION,
            title: `${actor.displayName} mentioned you`,
            body: `In "${post.title.slice(0, 50)}": ${dto.content.slice(0, 100)}`,
            link: `/posts/${post.id}`,
            recipientId: u.id,
            actorId: actor.id,
          });
        }
      }
    }

    return {
      ...comment,
      userVote: 0,
      replies: [],
    };
  }

  async update(
    commentId: string,
    user: { id: string; role: Role },
    dto: UpdateCommentDto,
  ) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment || comment.isRemoved) {
      throw new NotFoundException('Comment not found');
    }

    const isPrivileged = user.role === Role.ADMIN || user.role === Role.MODERATOR;
    if (comment.authorId !== user.id && !isPrivileged) {
      throw new ForbiddenException('You can only edit your own comments');
    }

    const updated = await this.prisma.comment.update({
      where: { id: commentId },
      data: { content: dto.content.trim() },
      include: { author: { select: PUBLIC_USER_SELECT } },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'comment',
      action: 'upsert',
      id: updated.id,
    });

    return updated;
  }

  async remove(commentId: string, user: { id: string; role: Role }) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment || comment.isRemoved) {
      throw new NotFoundException('Comment not found');
    }

    const isPrivileged = user.role === Role.ADMIN || user.role === Role.MODERATOR;
    if (comment.authorId !== user.id && !isPrivileged) {
      throw new ForbiddenException('You can only delete your own comments');
    }

    await this.prisma.comment.update({
      where: { id: commentId },
      data: { isRemoved: true },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'comments',
      action: 'delete',
      id: commentId,
    });

    return { deleted: true, id: commentId };
  }
}
