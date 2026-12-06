import {
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { slugify } from '../common/utils/slug.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';

export class CreateTagDto {
  @ApiProperty({ example: 'graphql' })
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  name!: string;
}

@Injectable()
export class TagsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
  ) {}

  async findAll(limit = 30) {
    return this.prisma.tag.findMany({
      take: limit,
      orderBy: [{ posts: { _count: 'desc' } }, { name: 'asc' }],
      include: {
        _count: { select: { posts: true } },
      },
    });
  }

  async create(dto: CreateTagDto) {
    const name = dto.name.trim().toLowerCase();
    const slug = slugify(name);
    const existing = await this.prisma.tag.findFirst({
      where: { OR: [{ name }, { slug }] },
    });
    if (existing) {
      throw new ConflictException('Tag already exists');
    }
    const tag = await this.prisma.tag.create({ data: { name, slug } });
    await this.queueService.enqueueSearchSync({ entity: 'tag', action: 'upsert', id: tag.id });
    return tag;
  }

  async remove(id: string) {
    const tag = await this.prisma.tag.findUnique({ where: { id } });
    if (!tag) throw new NotFoundException('Tag not found');
    await this.prisma.tag.delete({ where: { id } });
    await this.queueService.enqueueSearchSync({ entity: 'tags', action: 'delete', id });
    return { deleted: true, id };
  }
}

@ApiTags('Tags')
@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Get()
  @ApiOperation({ summary: 'List trending and popular tags' })
  findAll(@Query('limit') limit?: string) {
    return this.tagsService.findAll(limit ? Math.min(Number(limit) || 30, 100) : 30);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a tag (Admin/Moderator)' })
  create(@Body() dto: CreateTagDto) {
    return this.tagsService.create(dto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a tag (Admin/Moderator)' })
  remove(@Param('id') id: string) {
    return this.tagsService.remove(id);
  }
}

@Module({
  controllers: [TagsController],
  providers: [TagsService],
  exports: [TagsService],
})
export class TagsModule {}
