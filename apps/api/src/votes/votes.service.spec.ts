import { NotFoundException } from '@nestjs/common';
import { VotesService } from './votes.module';

describe('VotesService', () => {
  let service: VotesService;

  const tx = {
    vote: {
      findUnique: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      update: jest.fn(),
    },
    post: {
      update: jest.fn(),
    },
    comment: {
      update: jest.fn(),
    },
    user: {
      update: jest.fn(),
    },
  };

  const mockPrisma = {
    post: { findUnique: jest.fn() },
    comment: { findUnique: jest.fn() },
    $transaction: jest.fn((cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new VotesService(mockPrisma as never);
  });

  it('throws NotFoundException when post does not exist', async () => {
    mockPrisma.post.findUnique.mockResolvedValue(null);
    await expect(service.votePost('missing', 'u1', 1)).rejects.toThrow(NotFoundException);
  });

  it('adds an upvote and increments author reputation', async () => {
    mockPrisma.post.findUnique.mockResolvedValue({
      id: 'p1',
      authorId: 'author1',
      score: 10,
      commentCount: 2,
      isRemoved: false,
      createdAt: new Date(),
    });
    tx.vote.findUnique.mockResolvedValue(null);
    tx.post.update.mockResolvedValue({ id: 'p1', score: 11 });

    const res = await service.votePost('p1', 'voter1', 1);

    expect(res).toEqual({ id: 'p1', score: 11, userVote: 1 });
    expect(tx.vote.create).toHaveBeenCalledWith({
      data: { userId: 'voter1', postId: 'p1', value: 1 },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'author1' },
      data: { reputation: { increment: 5 } },
    });
  });

  it('toggles off an existing identical vote', async () => {
    mockPrisma.post.findUnique.mockResolvedValue({
      id: 'p1',
      authorId: 'author1',
      score: 11,
      commentCount: 2,
      isRemoved: false,
      createdAt: new Date(),
    });
    tx.vote.findUnique.mockResolvedValue({ id: 'v1', value: 1 });
    tx.post.update.mockResolvedValue({ id: 'p1', score: 10 });

    const res = await service.votePost('p1', 'voter1', 1);

    expect(res).toEqual({ id: 'p1', score: 10, userVote: 0 });
    expect(tx.vote.delete).toHaveBeenCalledWith({ where: { id: 'v1' } });
  });
});
