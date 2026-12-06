import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  const mockPrisma = {
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    room: {
      findMany: jest.fn(),
    },
    roomMember: {
      createMany: jest.fn(),
    },
  };
  const mockJwt = {
    signAsync: jest.fn().mockResolvedValue('signed-jwt-token'),
    verifyAsync: jest.fn(),
  };
  const mockConfig = {
    get: jest.fn((key: string, def?: string) => def ?? 'test-secret'),
  };
  const mockQueue = {
    enqueueSearchSync: jest.fn(),
    enqueuePasswordResetEmail: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      mockPrisma as never,
      mockJwt as unknown as JwtService,
      mockConfig as unknown as ConfigService,
      mockQueue as never,
    );
  });

  it('registers a new user and issues tokens', async () => {
    mockPrisma.user.findFirst.mockResolvedValue(null);
    mockPrisma.user.create.mockResolvedValue({
      id: 'u1',
      email: 'alex@example.com',
      username: 'alex_dev',
      displayName: 'Alex',
      role: Role.MEMBER,
      status: UserStatus.ACTIVE,
      reputation: 0,
      onboarded: false,
      createdAt: new Date(),
    });
    mockPrisma.room.findMany.mockResolvedValue([{ id: 'r1' }]);

    const res = await service.register({
      email: 'Alex@Example.com',
      username: 'Alex_Dev',
      displayName: 'Alex',
      password: 'Password123!',
    });

    expect(res.user.username).toBe('alex_dev');
    expect(res.accessToken).toBe('signed-jwt-token');
    expect(mockPrisma.roomMember.createMany).toHaveBeenCalledTimes(1);
    expect(mockQueue.enqueueSearchSync).toHaveBeenCalledWith({
      entity: 'user',
      action: 'upsert',
      id: 'u1',
    });
  });

  it('throws ConflictException when email already exists', async () => {
    mockPrisma.user.findFirst.mockResolvedValue({
      email: 'alex@example.com',
      username: 'other',
    });

    await expect(
      service.register({
        email: 'alex@example.com',
        username: 'new_user',
        displayName: 'Alex',
        password: 'Password123!',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects invalid password on login', async () => {
    const hash = await bcrypt.hash('CorrectPass123!', 10);
    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'alex@example.com',
      username: 'alex_dev',
      passwordHash: hash,
      status: UserStatus.ACTIVE,
      suspendedUntil: null,
      role: Role.MEMBER,
    });

    await expect(
      service.login({ emailOrUsername: 'alex@example.com', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('blocks banned users from logging in', async () => {
    const hash = await bcrypt.hash('Password123!', 10);
    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'alex@example.com',
      username: 'alex_dev',
      passwordHash: hash,
      status: UserStatus.BANNED,
      suspendedUntil: null,
      role: Role.MEMBER,
    });

    await expect(
      service.login({ emailOrUsername: 'alex@example.com', password: 'Password123!' }),
    ).rejects.toThrow(ForbiddenException);
  });
});
