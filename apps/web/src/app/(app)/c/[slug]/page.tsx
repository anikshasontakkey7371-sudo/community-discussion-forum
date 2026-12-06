'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { Category, PaginatedResponse, Post } from '@/types';
import { PostCard } from '@/components/forum/PostCard';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function CategoryPage() {
  const params = useParams<{ slug: string }>();
  const { user } = useAuth();
  const slug = params.slug;

  const [category, setCategory] = useState<Category | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [sort, setSort] = useState<'trending' | 'newest' | 'popular'>('trending');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiFetch<Category>(`/categories/${slug}`, { skipAuth: true }),
      apiFetch<PaginatedResponse<Post>>(`/posts?category=${slug}&sort=${sort}&limit=25`),
    ])
      .then(([cat, postRes]) => {
        setCategory(cat);
        setPosts(postRes.items);
      })
      .catch(() => {
        setCategory(null);
        setPosts([]);
      })
      .finally(() => setLoading(false));
  }, [slug, sort]);

  return (
    <div className="container mx-auto max-w-4xl py-6 space-y-5">
      {category ? (
        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span
              className="mt-1 h-4 w-4 rounded-full shrink-0"
              style={{ backgroundColor: category.color }}
            />
            <div>
              <h1 className="text-xl font-bold">{category.name}</h1>
              <p className="text-sm text-muted-foreground mt-0.5">{category.description}</p>
            </div>
          </div>
          <Link href={user ? '/posts/new' : '/login'}>
            <Button size="sm" className="gap-1.5">
              <Plus className="h-4 w-4" />
              New Thread
            </Button>
          </Link>
        </Card>
      ) : !loading ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          Community category not found.
        </Card>
      ) : null}

      <div className="flex items-center gap-2">
        {(['trending', 'newest', 'popular'] as const).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={sort === s ? 'default' : 'outline'}
            onClick={() => setSort(s)}
            className="capitalize"
          >
            {s}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-xl" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No discussions in this community yet.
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
