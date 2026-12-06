import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FlagStatus, Role } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import {
  CreateFlagDto,
  ResolveFlagDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './dto/moderation.dto';
import { ModerationService } from './moderation.service';

@ApiTags('Moderation & Admin')
@Controller('moderation')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Post('flags')
  @ApiOperation({ summary: 'Report a post or comment for moderation review' })
  createFlag(@CurrentUser('id') userId: string, @Body() dto: CreateFlagDto) {
    return this.moderationService.createFlag(userId, dto);
  }

  @Get('flags')
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiOperation({ summary: 'List content flags/reports (Moderator/Admin)' })
  @ApiQuery({ name: 'status', enum: FlagStatus, required: false })
  listFlags(@Query() pagination: PaginationDto, @Query('status') status?: FlagStatus) {
    return this.moderationService.listFlags(pagination, status);
  }

  @Patch('flags/:id/resolve')
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiOperation({ summary: 'Approve or reject a flag and optionally remove content' })
  resolveFlag(
    @Param('id') id: string,
    @CurrentUser('id') reviewerId: string,
    @Body() dto: ResolveFlagDto,
  ) {
    return this.moderationService.resolveFlag(id, reviewerId, dto);
  }

  @Patch('users/:id/status')
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiOperation({ summary: 'Suspend, ban, or reactivate a user (Moderator/Admin)' })
  updateUserStatus(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.moderationService.updateUserStatus(id, actorId, dto);
  }

  @Patch('users/:id/role')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Update a user role (Admin only)' })
  updateUserRole(
    @Param('id') id: string,
    @CurrentUser('id') actorId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.moderationService.updateUserRole(id, actorId, dto);
  }

  @Get('logs')
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiOperation({ summary: 'View moderation activity audit logs' })
  listLogs(@Query() pagination: PaginationDto) {
    return this.moderationService.listLogs(pagination);
  }

  @Get('admin/stats')
  @Roles(Role.ADMIN, Role.MODERATOR)
  @ApiOperation({ summary: 'Get platform analytics & activity charts for Admin Dashboard' })
  getAdminStats() {
    return this.moderationService.getAdminStats();
  }
}
