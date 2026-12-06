'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Hash, MessageSquare, Search as SearchIcon, User as UserIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Category } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface SearchResponse {
  engine: string;
  query: string;
  type: string;
  page: number;
  limit: number;
  results: {
    posts?: { hits: Array<Record<string, unknown>>; total: number };
    comments?: { hits: Array<Record<string, unknown>>; total: number };
    users?: { hits: Array<Record<string, unknown>>; total: number };
    categories?: { hits: Array<Record<string, unknown>>; total: number };
    tags?: { hits: Array<Record<string, unknown>>; total: number };
  };
}

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'posts', label: 'Posts' },
  { key: 'comments', label: 'Comments' },
  { key: 'users', label: 'Users' },
  { key: 'categories', label: 'Categories' },
  { key: 'tags', label: 'Tags' },
] as const;

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialQ = searchParams.get('q') || '';
  const type = searchParams.get('type') || 'all';
  const category = searchParams.get('category') || '';
  const page = Number(searchParams.get('page') || 1);

  const [queryInput, setQueryInput] = useState(initialQ);
  const [data, setData] = useState<SearchResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch<Category[]>('/categories', { skipAuth: true })
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    const qs = new URLSearchParams({
      q: initialQ,
      type,
      page: String(page),
      limit: '20',
    });
    if (category) qs.set('category', category);

    apiFetch<SearchResponse>(`/search?${qs.toString()}`, { skipAuth: true })
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [initialQ, type, category, page]);

  const navigateSearch = (next: Record<string, string>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(next).forEach(([k, v]) => {
      if (v) params.set(k, v);
      else params.delete(k);
    });
    if (!('page' in next)) params.set('page', '1');
    router.push(`/search?${params.toString()}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigateSearch({ q: queryInput.trim() });
  };

  return (
    <div className="container mx-auto max-w-4xl py-6 space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Global Search</h1>
        <p className="text-sm text-muted-foreground">
          Powered by Meilisearch across posts, comments, users, categories, and tags.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search anything..."
            className="pl-9"
          />
        </div>

        <select
          value={category}
          onChange={(e) => navigateSearch({ category: e.target.value })}
          className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>

        <Button type="submit">Search</Button>
      </form>

      <div className="flex flex-wrap items-center gap-1.5 border-b pb-3">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => navigateSearch({ type: t.key })}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              type === t.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {t.label}
          </button>
        ))}
        {data && (
          <span className="ml-auto text-[11px] text-muted-foreground">
            Engine: {data.engine}
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Searching...</p>
      ) : !data ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Search service unavailable.
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Posts */}
          {data.results.posts && data.results.posts.hits.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Posts ({data.results.posts.total})
              </h2>
              {data.results.posts.hits.map((hit) => (
                <Link key={String(hit.id)} href={`/posts/${String(hit.id)}`} className="block">
                  <Card className="p-4 hover:border-primary/40 transition-colors">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground mb-1">
                      <Badge variant="secondary">{String(hit.categoryName || 'Discussion')}</Badge>
                      <span>by @{String(hit.authorUsername || 'user')}</span>
                    </div>
                    <h3 className="font-semibold">{String(hit.title)}</h3>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                      {String(hit.content || '')}
                    </p>
                  </Card>
                </Link>
              ))}
            </div>
          )}

          {/* Comments */}
          {data.results.comments && data.results.comments.hits.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Comments ({data.results.comments.total})
              </h2>
              {data.results.comments.hits.map((hit) => (
                <Link key={String(hit.id)} href={`/posts/${String(hit.postId)}`} className="block">
                  <Card className="p-4 hover:border-primary/40 transition-colors space-y-1">
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5" />@{String(hit.authorUsername)} on{' '}
                      <span className="font-medium text-foreground">{String(hit.postTitle)}</span>
                    </p>
                    <p className="text-sm line-clamp-2">{String(hit.content)}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}

          {/* Users */}
          {data.results.users && data.results.users.hits.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Users ({data.results.users.total})
              </h2>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {data.results.users.hits.map((hit) => (
                  <Link
                    key={String(hit.id)}
                    href={`/u/${String(hit.username)}`}
                    className="block"
                  >
                    <Card className="p-3.5 hover:border-primary/40 transition-colors flex items-center gap-3">
                      <UserIcon className="h-4 w-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">
                          {String(hit.displayName)}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          @{String(hit.username)}
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Categories */}
          {data.results.categories && data.results.categories.hits.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Categories ({data.results.categories.total})
              </h2>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {data.results.categories.hits.map((hit) => (
                  <Link key={String(hit.id)} href={`/c/${String(hit.slug)}`} className="block">
                    <Card className="p-3.5 hover:border-primary/40 transition-colors">
                      <p className="font-medium text-sm">{String(hit.name)}</p>
                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {String(hit.description)}
                      </p>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Tags */}
          {data.results.tags && data.results.tags.hits.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                Tags ({data.results.tags.total})
              </h2>
              <div className="flex flex-wrap gap-2">
                {data.results.tags.hits.map((hit) => (
                  <Link key={String(hit.id)} href={`/feed?tag=${String(hit.slug)}`}>
                    <Badge variant="outline" className="gap-1 py-1 px-2.5 hover:bg-accent">
                      <Hash className="h-3 w-3" />
                      {String(hit.name)}
                    </Badge>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="container mx-auto py-8 text-sm">Loading search...</div>}>
      <SearchContent />
    </Suspense>
  );
}
