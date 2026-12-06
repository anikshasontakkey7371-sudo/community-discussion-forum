'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { PaginatedResponse, Post } from '@/types';
import { PostCard } from '@/components/forum/PostCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function BookmarksPage() {
  const { user, loading: authLoading } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<PaginatedResponse<Post>>('/users/me/bookmarks')
      .then((res) => setPosts(res.items))
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading || loading) {
    return (
      <div className="container mx-auto max-w-4xl py-6 space-y-3">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-3">
          <p className="font-semibold">Sign in to view your saved discussions</p>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl py-6 space-y-5">
      <div className="flex items-center gap-2.5">
        <Bookmark className="h-5 w-5 text-primary" />
        <h1 className="text-2xl font-bold tracking-tight">Saved Bookmarks</h1>
      </div>

      {posts.length === 0 ? (
        <Card className="p-10 text-center space-y-2 text-muted-foreground">
          <p className="font-medium text-foreground">No bookmarks yet</p>
          <p className="text-sm">Save interesting threads from the feed to revisit them here.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </div>
  );
}
