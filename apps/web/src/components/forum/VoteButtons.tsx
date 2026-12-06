'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowBigDown, ArrowBigUp } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

interface VoteButtonsProps {
  targetType: 'post' | 'comment';
  targetId: string;
  initialScore: number;
  initialUserVote?: number;
  orientation?: 'vertical' | 'horizontal';
}

export function VoteButtons({
  targetType,
  targetId,
  initialScore,
  initialUserVote = 0,
  orientation = 'horizontal',
}: VoteButtonsProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [score, setScore] = useState(initialScore);
  const [userVote, setUserVote] = useState(initialUserVote);
  const [pending, setPending] = useState(false);

  const handleVote = async (value: 1 | -1) => {
    if (!user) {
      toast({ title: 'Sign in to vote on discussions' });
      router.push('/login');
      return;
    }
    if (pending) return;

    const prevScore = score;
    const prevVote = userVote;
    const nextVote = prevVote === value ? 0 : value;
    const delta = nextVote - prevVote;

    setScore(prevScore + delta);
    setUserVote(nextVote);
    setPending(true);

    try {
      const endpoint =
        targetType === 'post' ? `/votes/posts/${targetId}` : `/votes/comments/${targetId}`;
      const res = await apiFetch<{ score: number; userVote: number }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ value }),
      });
      setScore(res.score);
      setUserVote(res.userVote);
    } catch (err) {
      setScore(prevScore);
      setUserVote(prevVote);
      toast({ title: (err as Error).message || 'Could not record vote', variant: 'error' });
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-lg border bg-muted/40',
        orientation === 'vertical' ? 'flex-col py-1 px-0.5 gap-0.5' : 'px-1 py-0.5 gap-1',
      )}
    >
      <button
        type="button"
        onClick={() => handleVote(1)}
        aria-label="Upvote"
        className={cn(
          'rounded-md p-1 transition-colors hover:bg-background',
          userVote === 1 ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <ArrowBigUp className={cn('h-4 w-4', userVote === 1 && 'fill-current')} />
      </button>
      <span
        className={cn(
          'text-xs font-semibold tabular-nums min-w-[1.5rem] text-center',
          userVote === 1 && 'text-primary',
          userVote === -1 && 'text-destructive',
        )}
      >
        {score}
      </span>
      <button
        type="button"
        onClick={() => handleVote(-1)}
        aria-label="Downvote"
        className={cn(
          'rounded-md p-1 transition-colors hover:bg-background',
          userVote === -1 ? 'text-destructive' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        <ArrowBigDown className={cn('h-4 w-4', userVote === -1 && 'fill-current')} />
      </button>
    </div>
  );
}
