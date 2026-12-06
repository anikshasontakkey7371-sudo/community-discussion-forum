import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ChatService } from './chat.service';
import {
  CreateDirectRoomDto,
  CreateRoomDto,
  ListMessagesQueryDto,
  SendMessageDto,
} from './dto/chat.dto';

@ApiTags('Chat')
@Controller('chat')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get('rooms')
  @ApiOperation({ summary: 'List chat channels and direct message rooms' })
  listRooms(@CurrentUser('id') userId: string) {
    return this.chatService.listRooms(userId);
  }

  @Post('rooms')
  @ApiOperation({ summary: 'Create a public or private chat channel' })
  createRoom(@CurrentUser('id') userId: string, @Body() dto: CreateRoomDto) {
    return this.chatService.createRoom(userId, dto);
  }

  @Post('rooms/direct')
  @ApiOperation({ summary: 'Get or create a 1-to-1 direct message conversation' })
  getOrCreateDirectRoom(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateDirectRoomDto,
  ) {
    return this.chatService.getOrCreateDirectRoom(userId, dto);
  }

  @Post('rooms/:roomId/join')
  @ApiOperation({ summary: 'Join a public chat room' })
  joinRoom(@Param('roomId') roomId: string, @CurrentUser('id') userId: string) {
    return this.chatService.joinRoom(roomId, userId);
  }

  @Post('rooms/:roomId/leave')
  @ApiOperation({ summary: 'Leave a chat room' })
  leaveRoom(@Param('roomId') roomId: string, @CurrentUser('id') userId: string) {
    return this.chatService.leaveRoom(roomId, userId);
  }

  @Patch('rooms/:roomId/read')
  @ApiOperation({ summary: 'Mark room messages as read' })
  markRoomRead(@Param('roomId') roomId: string, @CurrentUser('id') userId: string) {
    return this.chatService.markRoomRead(roomId, userId);
  }

  @Get('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Get paginated message history for a room' })
  getMessages(
    @Param('roomId') roomId: string,
    @CurrentUser('id') userId: string,
    @Query() query: ListMessagesQueryDto,
  ) {
    return this.chatService.getMessages(roomId, userId, query);
  }

  @Post('rooms/:roomId/messages')
  @ApiOperation({ summary: 'Send a message to a room (also broadcasts over Socket.IO)' })
  sendMessage(
    @Param('roomId') roomId: string,
    @CurrentUser('id') userId: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.chatService.sendMessage(roomId, userId, dto);
  }

  @Get('presence')
  @ApiOperation({ summary: 'Get currently online user IDs' })
  getOnlineUsers() {
    return this.chatService.getOnlineUsers();
  }
}
