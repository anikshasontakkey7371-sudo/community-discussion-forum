import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { RealtimeService } from '../realtime/realtime.service';
import { RedisService } from '../redis/redis.service';
import { ChatService } from './chat.service';
import { AttachmentDto } from '../posts/dto/post.dto';

interface AuthenticatedSocket extends Socket {
  data: {
    userId?: string;
    username?: string;
  };
}

@WebSocketGateway({
  cors: {
    origin: true,
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly chatService: ChatService,
    private readonly redisService: RedisService,
    private readonly realtimeService: RealtimeService,
  ) {}

  afterInit(server: Server) {
    this.realtimeService.setServer(server);
  }

  async handleConnection(client: AuthenticatedSocket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

      if (!token) {
        client.disconnect(true);
        return;
      }

      const payload = await this.jwtService.verifyAsync<{ sub: string; username: string }>(token, {
        secret: this.configService.get<string>(
          'JWT_ACCESS_SECRET',
          'dev-insecure-access-secret-change-me',
        ),
      });

      client.data.userId = payload.sub;
      client.data.username = payload.username;

      await client.join(`user:${payload.sub}`);

      const roomIds = await this.chatService.getUserRoomIds(payload.sub);
      for (const roomId of roomIds) {
        await client.join(`room:${roomId}`);
      }

      const becameOnline = await this.redisService.addSocketPresence(payload.sub, client.id);
      if (becameOnline) {
        this.server.emit('presence:online', {
          userId: payload.sub,
          username: payload.username,
        });
      }
    } catch (err) {
      this.logger.warn(`Socket auth failed: ${(err as Error).message}`);
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data.userId;
    if (!userId) return;

    const becameOffline = await this.redisService.removeSocketPresence(userId, client.id);
    if (becameOffline) {
      this.server.emit('presence:offline', {
        userId,
        username: client.data.username,
      });
    }
  }

  @SubscribeMessage('room:join')
  async handleJoinRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    const userId = this.requireUser(client);
    await this.chatService.joinRoom(payload.roomId, userId);
    await client.join(`room:${payload.roomId}`);
    return { joined: true, roomId: payload.roomId };
  }

  @SubscribeMessage('room:leave')
  async handleLeaveRoom(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    this.requireUser(client);
    await client.leave(`room:${payload.roomId}`);
    return { left: true, roomId: payload.roomId };
  }

  @SubscribeMessage('message:send')
  async handleSendMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    payload: { roomId: string; content: string; attachments?: AttachmentDto[] },
  ) {
    const userId = this.requireUser(client);
    const message = await this.chatService.sendMessage(payload.roomId, userId, {
      content: payload.content,
      attachments: payload.attachments,
    });
    return { ok: true, message };
  }

  @SubscribeMessage('typing:start')
  handleTypingStart(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    const userId = this.requireUser(client);
    client.to(`room:${payload.roomId}`).emit('typing:start', {
      roomId: payload.roomId,
      userId,
      username: client.data.username,
    });
  }

  @SubscribeMessage('typing:stop')
  handleTypingStop(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    const userId = this.requireUser(client);
    client.to(`room:${payload.roomId}`).emit('typing:stop', {
      roomId: payload.roomId,
      userId,
      username: client.data.username,
    });
  }

  private requireUser(client: AuthenticatedSocket): string {
    if (!client.data.userId) {
      throw new WsException('Unauthorized');
    }
    return client.data.userId;
  }
}
