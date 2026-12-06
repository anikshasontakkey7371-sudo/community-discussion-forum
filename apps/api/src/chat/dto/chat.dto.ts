import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { AttachmentDto } from '../../posts/dto/post.dto';

export class CreateRoomDto {
  @ApiProperty({ example: 'architecture-chat' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name!: string;

  @ApiPropertyOptional({ example: 'Real-time system design discussions' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ enum: ['PUBLIC', 'PRIVATE'], default: 'PUBLIC' })
  @IsOptional()
  @IsIn(['PUBLIC', 'PRIVATE'])
  type?: 'PUBLIC' | 'PRIVATE' = 'PUBLIC';
}

export class CreateDirectRoomDto {
  @ApiProperty({ description: 'Target user ID to message directly' })
  @IsString()
  targetUserId!: string;
}

export class SendMessageDto {
  @ApiProperty({ example: 'Hey everyone, check out this benchmark!' })
  @IsString()
  @MaxLength(4000)
  content!: string;

  @ApiPropertyOptional({ type: [AttachmentDto] })
  @IsOptional()
  @IsArray()
  @Type(() => AttachmentDto)
  attachments?: AttachmentDto[];
}

export class ListMessagesQueryDto extends PaginationDto {}
