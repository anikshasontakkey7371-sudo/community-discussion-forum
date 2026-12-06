import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class SearchQueryDto {
  @ApiPropertyOptional({ description: 'Search query string' })
  @IsOptional()
  @IsString()
  q?: string = '';

  @ApiPropertyOptional({
    enum: ['all', 'posts', 'comments', 'users', 'categories', 'tags'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['all', 'posts', 'comments', 'users', 'categories', 'tags'])
  type?: 'all' | 'posts' | 'comments' | 'users' | 'categories' | 'tags' = 'all';

  @ApiPropertyOptional({ description: 'Filter posts by category slug' })
  @IsOptional()
  @IsString()
  category?: string;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}
