'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Award, Calendar, Edit2, MessageSquare, Send, Shield } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useSocket } from '@/lib/socket-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { Post, User } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

interface ProfileResponse extends User {
  posts: Post[];
  comments: Array<{
    id: string;
    content: string;
    score: number;
    createdAt: string;
    post: { id: string; title: string; slug: string };
  }>;
}

export default function UserProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { onlineUserIds } = useSocket();

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [tab, setTab] = useState<'posts' | 'comments'>('posts');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<ProfileResponse>(`/users/${params.username}`, { skipAuth: true })
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, [params.username]);

  const handleStartDM = async () => {
    if (!profile) return;
    if (!currentUser) {
      router.push('/login');
      return;
    }
    const room = await apiFetch<{ id: string }>('/chat/rooms/direct', {
      method: 'POST',
      body: JSON.stringify({ targetUserId: profile.id }),
    });
    router.push(`/chat?room=${room.id}`);
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-4xl py-6 space-y-4">
        <Skeleton className="h-44 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="container mx-auto max-w-4xl py-12 text-center">
        <p className="text-lg font-semibold">User @{params.username} not found</p>
      </div>
    );
  }

  const isMe = currentUser?.id === profile.id;
  const isOnline = profile.isOnline || onlineUserIds.has(profile.id);

  return (
    <div className="container mx-auto max-w-4xl py-6 space-y-6">
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <UserAvatar
              src={profile.avatarUrl}
              name={profile.displayName}
              size="xl"
              isOnline={isOnline}
            />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold">{profile.displayName}</h1>
                {profile.role !== 'MEMBER' && (
                  <Badge variant="default" className="gap-1">
                    <Shield className="h-3 w-3" />
                    {profile.role}
                  </Badge>
                )}
                <Badge variant={isOnline ? 'success' : 'secondary'}>
                  {isOnline ? 'Online' : 'Offline'}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">@{profile.username}</p>
              {profile.bio && <p className="text-sm pt-1 max-w-xl">{profile.bio}</p>}

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {new Date(profile.createdAt).toLocaleDateString()}
                </span>
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <Award className="h-3.5 w-3.5 text-amber-500" />
                  {profile.reputation} reputation
                </span>
                <span>{profile._count?.posts ?? 0} posts</span>
                <span>{profile._count?.comments ?? 0} comments</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isMe ? (
              <Link href="/settings/profile">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit Profile
                </Button>
              </Link>
            ) : (
              <Button size="sm" onClick={handleStartDM} className="gap-1.5">
                <Send className="h-3.5 w-3.5" />
                Direct Message
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="flex items-center gap-2 border-b pb-3">
        <button
          onClick={() => setTab('posts')}
          className={cn(
            'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            tab === 'posts'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted',
          )}
        >
          Created Posts ({profile.posts.length})
        </button>
        <button
          onClick={() => setTab('comments')}
          className={cn(
            'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            tab === 'comments'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted',
          )}
        >
          Recent Comments ({profile.comments.length})
        </button>
      </div>

      {tab === 'posts' ? (
        profile.posts.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No discussions created yet.
          </Card>
        ) : (
          <div className="space-y-3">
            {profile.posts.map((post) => (
              <Link key={post.id} href={`/posts/${post.id}`} className="block">
                <Card className="p-4 hover:border-primary/40 transition-colors">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                    <Badge variant="secondary">{post.category.name}</Badge>
                    <span>·</span>
                    <span>{formatRelativeTime(post.createdAt)}</span>
                  </div>
                  <h3 className="font-semibold">{post.title}</h3>
                  <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
                    <span>▲ {post.score}</span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {post.commentCount}
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        )
      ) : profile.comments.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No comments posted yet.
        </Card>
      ) : (
        <div className="space-y-3">
          {profile.comments.map((comment) => (
            <Link key={comment.id} href={`/posts/${comment.post.id}`} className="block">
              <Card className="p-4 hover:border-primary/40 transition-colors space-y-1.5">
                <p className="text-xs text-muted-foreground">
                  Commented on <span className="font-medium text-foreground">{comment.post.title}</span> ·{' '}
                  {formatRelativeTime(comment.createdAt)}
                </p>
                <p className="text-sm line-clamp-2">{comment.content}</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
