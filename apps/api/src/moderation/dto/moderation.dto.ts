import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FlagReason, FlagStatus, FlagTargetType, Role, UserStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateFlagDto {
  @ApiProperty({ enum: FlagTargetType })
  @IsEnum(FlagTargetType)
  targetType!: FlagTargetType;

  @ApiProperty()
  @IsString()
  targetId!: string;

  @ApiProperty({ enum: FlagReason })
  @IsEnum(FlagReason)
  reason!: FlagReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(600)
  details?: string;
}

export class ResolveFlagDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsEnum(FlagStatus)
  status!: FlagStatus;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  removeContent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(400)
  resolutionNote?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status!: UserStatus;

  @ApiPropertyOptional({ description: 'Hours to suspend when status is SUSPENDED', default: 24 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(24 * 365)
  suspendHours?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class UpdateUserRoleDto {
  @ApiProperty({ enum: Role })
  @IsEnum(Role)
  role!: Role;
}
