import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '../common/utils/slug.util';
import { PrismaService } from '../prisma/prisma.service';
import { QueueService } from '../queue/queue.service';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queueService: QueueService,
  ) {}

  async findAll(includeArchived = false) {
    return this.prisma.category.findMany({
      where: includeArchived ? {} : { isArchived: false },
      orderBy: [{ posts: { _count: 'desc' } }, { name: 'asc' }],
      include: {
        _count: {
          select: { posts: { where: { isRemoved: false } } },
        },
      },
    });
  }

  async findBySlug(slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        _count: {
          select: { posts: { where: { isRemoved: false } } },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category "${slug}" not found`);
    }
    return category;
  }

  async create(dto: CreateCategoryDto) {
    const slug = dto.slug ? slugify(dto.slug) : slugify(dto.name);
    const existing = await this.prisma.category.findFirst({
      where: { OR: [{ name: dto.name.trim() }, { slug }] },
    });

    if (existing) {
      throw new ConflictException('Category name or slug already exists');
    }

    const created = await this.prisma.category.create({
      data: {
        name: dto.name.trim(),
        slug,
        description: dto.description.trim(),
        icon: dto.icon || 'MessageSquare',
        color: dto.color || '#6366f1',
      },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'category',
      action: 'upsert',
      id: created.id,
    });

    return created;
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Category not found');

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.icon !== undefined ? { icon: dto.icon } : {}),
        ...(dto.color !== undefined ? { color: dto.color } : {}),
        ...(dto.isArchived !== undefined ? { isArchived: dto.isArchived } : {}),
      },
    });

    await this.queueService.enqueueSearchSync({
      entity: 'category',
      action: 'upsert',
      id: updated.id,
    });

    return updated;
  }

  async remove(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { posts: true } } },
    });
    if (!category) throw new NotFoundException('Category not found');

    if (category._count.posts > 0) {
      // Soft-archive if posts depend on it
      const archived = await this.prisma.category.update({
        where: { id },
        data: { isArchived: true },
      });
      await this.queueService.enqueueSearchSync({
        entity: 'category',
        action: 'upsert',
        id: archived.id,
      });
      return { archived: true, category: archived };
    }

    await this.prisma.category.delete({ where: { id } });
    await this.queueService.enqueueSearchSync({
      entity: 'categories',
      action: 'delete',
      id,
    });
    return { deleted: true, id };
  }
}
