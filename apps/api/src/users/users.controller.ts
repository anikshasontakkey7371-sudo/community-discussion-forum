import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PaginationDto } from '../common/dto/pagination.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List community members and top contributors' })
  @ApiQuery({ name: 'q', required: false })
  listUsers(@Query() pagination: PaginationDto, @Query('q') q?: string) {
    return this.usersService.listUsers(pagination, q);
  }

  @Get('me/bookmarks')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user bookmarked discussions' })
  getMyBookmarks(
    @CurrentUser('id') userId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.usersService.getMyBookmarks(userId, pagination);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update current user profile' })
  updateOwnProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateOwnProfile(userId, dto);
  }

  @Get(':username')
  @ApiOperation({ summary: 'Get public profile and activity by username' })
  getProfile(@Param('username') username: string) {
    return this.usersService.getProfileByUsername(username);
  }
}
