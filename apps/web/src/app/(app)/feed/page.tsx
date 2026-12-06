'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, Clock, Flame, Hash, Plus, TrendingUp, Users } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';
import { Category, PaginatedResponse, Post, Tag, User } from '@/types';
import { PostCard } from '@/components/forum/PostCard';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function FeedContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const sort = (searchParams.get('sort') as 'trending' | 'newest' | 'popular') || 'trending';
  const tagFilter = searchParams.get('tag') || '';
  const page = Number(searchParams.get('page') || 1);

  const [postsData, setPostsData] = useState<PaginatedResponse<Post> | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [topUsers, setTopUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        sort,
        page: String(page),
        limit: '15',
      });
      if (tagFilter) qs.set('tag', tagFilter);
      const data = await apiFetch<PaginatedResponse<Post>>(`/posts?${qs.toString()}`);
      setPostsData(data);
    } catch {
      setPostsData(null);
    } finally {
      setLoading(false);
    }
  }, [sort, tagFilter, page]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  useEffect(() => {
    apiFetch<Category[]>('/categories', { skipAuth: true })
      .then(setCategories)
      .catch(() => undefined);
    apiFetch<Tag[]>('/tags?limit=12', { skipAuth: true })
      .then(setTags)
      .catch(() => undefined);
    apiFetch<PaginatedResponse<User>>('/users?limit=5', { skipAuth: true })
      .then((res) => setTopUsers(res.items))
      .catch(() => undefined);
  }, []);

  const updateFilter = (next: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    if (!('page' in next)) params.set('page', '1');
    router.push(`/feed?${params.toString()}`);
  };

  return (
    <div className="container mx-auto py-6 grid lg:grid-cols-12 gap-6">
      {/* Main Feed Column */}
      <div className="lg:col-span-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {user ? `Welcome back, ${user.displayName.split(' ')[0]}` : 'Community Discussions'}
            </h1>
            <p className="text-sm text-muted-foreground">
              {tagFilter ? `Filtered by #${tagFilter}` : 'Discover trending, newest, and top-voted threads'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {tagFilter && (
              <Button variant="ghost" size="sm" onClick={() => updateFilter({ tag: '' })}>
                Clear #{tagFilter}
              </Button>
            )}
            <Link href={user ? '/posts/new' : '/login'}>
              <Button size="sm" className="gap-1.5">
                <Plus className="h-4 w-4" />
                Start Discussion
              </Button>
            </Link>
          </div>
        </div>

        {/* Sort Tabs */}
        <div className="flex items-center gap-1.5 border-b pb-3">
          {[
            { key: 'trending', label: 'Trending', icon: Flame },
            { key: 'newest', label: 'Latest', icon: Clock },
            { key: 'popular', label: 'Most Popular', icon: TrendingUp },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = sort === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => updateFilter({ sort: tab.key })}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Posts List */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-36 w-full rounded-xl" />
            ))}
          </div>
        ) : !postsData || postsData.items.length === 0 ? (
          <Card className="p-10 text-center space-y-3">
            <p className="text-base font-medium">No discussions found</p>
            <p className="text-sm text-muted-foreground">
              Be the first to start a conversation in this feed.
            </p>
            <div>
              <Link href={user ? '/posts/new' : '/login'}>
                <Button size="sm">Create a Post</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <>
            <div className="space-y-3">
              {postsData.items.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>

            {postsData.meta.totalPages > 1 && (
              <div className="flex items-center justify-between pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => updateFilter({ page: String(page - 1) })}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {postsData.meta.page} of {postsData.meta.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!postsData.meta.hasNextPage}
                  onClick={() => updateFilter({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right Discovery Sidebar */}
      <aside className="lg:col-span-4 space-y-5">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Recommended Communities
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/c/${cat.slug}`}
                className="flex items-center justify-between rounded-lg p-2 hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="text-sm truncate font-medium">{cat.name}</span>
                </div>
                <Badge variant="secondary" className="text-[11px]">
                  {cat._count?.posts ?? 0}
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Hash className="h-4 w-4 text-primary" />
              Popular Topics
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => updateFilter({ tag: tagFilter === t.slug ? '' : t.slug })}
              >
                <Badge
                  variant={tagFilter === t.slug ? 'default' : 'outline'}
                  className="cursor-pointer hover:bg-accent"
                >
                  #{t.name}
                </Badge>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Award className="h-4 w-4 text-amber-500" />
              Top Contributors
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {topUsers.map((u) => (
              <Link
                key={u.id}
                href={`/u/${u.username}`}
                className="flex items-center justify-between rounded-lg p-1.5 hover:bg-muted transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar
                    src={u.avatarUrl}
                    name={u.displayName}
                    size="sm"
                    isOnline={u.isOnline}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{u.displayName}</p>
                    <p className="text-xs text-muted-foreground truncate">@{u.username}</p>
                  </div>
                </div>
                <Badge variant="secondary" className="text-[11px]">
                  {u.reputation} rep
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

export default function FeedPage() {
  return (
    <Suspense fallback={<div className="container mx-auto py-8 text-sm">Loading feed...</div>}>
      <FeedContent />
    </Suspense>
  );
}
