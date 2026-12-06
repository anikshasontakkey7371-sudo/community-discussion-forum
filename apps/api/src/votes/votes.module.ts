import {
  Body,
  Controller,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt } from 'class-validator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { computeTrendingScore } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';

export class VoteDto {
  @ApiProperty({ enum: [1, -1], example: 1 })
  @IsInt()
  @IsIn([1, -1])
  value!: 1 | -1;
}

@Injectable()
export class VotesService {
  constructor(private readonly prisma: PrismaService) {}

  async votePost(postId: string, userId: string, value: 1 | -1) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.isRemoved) {
      throw new NotFoundException('Post not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.vote.findUnique({
        where: { userId_postId: { userId, postId } },
      });

      let scoreDelta = 0;
      let userVote = 0;

      if (!existing) {
        await tx.vote.create({ data: { userId, postId, value } });
        scoreDelta = value;
        userVote = value;
      } else if (existing.value === value) {
        await tx.vote.delete({ where: { id: existing.id } });
        scoreDelta = -value;
        userVote = 0;
      } else {
        await tx.vote.update({ where: { id: existing.id }, data: { value } });
        scoreDelta = value - existing.value;
        userVote = value;
      }

      const newScore = post.score + scoreDelta;
      const updated = await tx.post.update({
        where: { id: postId },
        data: {
          score: newScore,
          trendingScore: computeTrendingScore(newScore, post.commentCount, post.createdAt),
        },
        select: { id: true, score: true },
      });

      if (post.authorId !== userId && scoreDelta !== 0) {
        await tx.user.update({
          where: { id: post.authorId },
          data: { reputation: { increment: scoreDelta * 5 } },
        });
      }

      return { ...updated, userVote };
    });
  }

  async voteComment(commentId: string, userId: string, value: 1 | -1) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment || comment.isRemoved) {
      throw new NotFoundException('Comment not found');
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.vote.findUnique({
        where: { userId_commentId: { userId, commentId } },
      });

      let scoreDelta = 0;
      let userVote = 0;

      if (!existing) {
        await tx.vote.create({ data: { userId, commentId, value } });
        scoreDelta = value;
        userVote = value;
      } else if (existing.value === value) {
        await tx.vote.delete({ where: { id: existing.id } });
        scoreDelta = -value;
        userVote = 0;
      } else {
        await tx.vote.update({ where: { id: existing.id }, data: { value } });
        scoreDelta = value - existing.value;
        userVote = value;
      }

      const updated = await tx.comment.update({
        where: { id: commentId },
        data: { score: { increment: scoreDelta } },
        select: { id: true, score: true },
      });

      if (comment.authorId !== userId && scoreDelta !== 0) {
        await tx.user.update({
          where: { id: comment.authorId },
          data: { reputation: { increment: scoreDelta * 2 } },
        });
      }

      return { ...updated, userVote };
    });
  }
}

@ApiTags('Votes')
@Controller('votes')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class VotesController {
  constructor(private readonly votesService: VotesService) {}

  @Post('posts/:postId')
  @ApiOperation({ summary: 'Upvote or downvote a post (toggles if same vote)' })
  votePost(
    @Param('postId') postId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: VoteDto,
  ) {
    return this.votesService.votePost(postId, userId, dto.value);
  }

  @Post('comments/:commentId')
  @ApiOperation({ summary: 'Upvote or downvote a comment (toggles if same vote)' })
  voteComment(
    @Param('commentId') commentId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: VoteDto,
  ) {
    return this.votesService.voteComment(commentId, userId, dto.value);
  }
}

@Module({
  controllers: [VotesController],
  providers: [VotesService],
  exports: [VotesService],
})
export class VotesModule {}
