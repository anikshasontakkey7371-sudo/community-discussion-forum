'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Flame,
  Hash,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRelativeTime } from '@/lib/utils';
import { Category, PaginatedResponse, Post, Tag } from '@/types';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UserAvatar } from '@/components/ui/avatar';

export default function LandingPage() {
  const { user } = useAuth();
  const [featuredPosts, setFeaturedPosts] = useState<Post[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);

  useEffect(() => {
    apiFetch<PaginatedResponse<Post>>('/posts?sort=trending&limit=4', { skipAuth: true })
      .then((res) => setFeaturedPosts(res.items))
      .catch(() => undefined);

    apiFetch<Category[]>('/categories', { skipAuth: true })
      .then(setCategories)
      .catch(() => undefined);

    apiFetch<Tag[]>('/tags?limit=10', { skipAuth: true })
      .then(setTags)
      .catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md">
        <div className="container mx-auto flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5 font-semibold text-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Sparkles className="h-4 w-4" />
            </span>
            <span>NexusForum</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-muted-foreground">
            <Link href="/feed" className="hover:text-foreground transition-colors">
              Discussions
            </Link>
            <Link href="/chat" className="hover:text-foreground transition-colors">
              Live Chat
            </Link>
            <Link href="/search" className="hover:text-foreground transition-colors">
              Explore
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {user ? (
              <Link href="/feed">
                <Button className="gap-1.5">
                  Open Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost">Log in</Button>
                </Link>
                <Link href="/register">
                  <Button className="gap-1.5">
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b bg-gradient-to-b from-primary/5 via-background to-background">
        <div className="container mx-auto py-16 lg:py-24 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <Badge className="px-3 py-1 text-xs font-medium">
              Reddit-grade threads · Discord real-time chat · Linear speed
            </Badge>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]">
              Where deep discussions meet{' '}
              <span className="text-primary">real-time community</span>.
            </h1>
            <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
              NexusForum brings structured Markdown threads, threaded replies, instant
              Meilisearch discovery, and Socket.IO live channels together in one calm,
              extensible community workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href="/feed">
                <Button size="lg" className="gap-2">
                  Explore Discussions
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href={user ? '/chat' : '/register'}>
                <Button size="lg" variant="outline" className="gap-2">
                  <MessageSquare className="h-4 w-4" />
                  {user ? 'Join Live Chat' : 'Create Free Account'}
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <Card className="bg-card/90 backdrop-blur">
              <CardHeader className="pb-2">
                <Flame className="h-5 w-5 text-primary mb-1" />
                <CardTitle className="text-base">Threaded Forum</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Markdown posts, nested comment trees, up/downvoting, and bookmarks.
              </CardContent>
            </Card>
            <Card className="bg-card/90 backdrop-blur">
              <CardHeader className="pb-2">
                <Zap className="h-5 w-5 text-emerald-500 mb-1" />
                <CardTitle className="text-base">Socket.IO Chat</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Public channels, private DMs, Redis presence, typing indicators & file sharing.
              </CardContent>
            </Card>
            <Card className="bg-card/90 backdrop-blur">
              <CardHeader className="pb-2">
                <TrendingUp className="h-5 w-5 text-amber-500 mb-1" />
                <CardTitle className="text-base">Meilisearch</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Sub-50ms search across posts, comments, users, categories, and tags.
              </CardContent>
            </Card>
            <Card className="bg-card/90 backdrop-blur">
              <CardHeader className="pb-2">
                <ShieldCheck className="h-5 w-5 text-sky-500 mb-1" />
                <CardTitle className="text-base">Moderation & Admin</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Role-based permissions, flag queues, audit logs, and analytics dashboards.
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Featured Discussions + Popular Communities + Trending Topics */}
      <section className="container mx-auto py-14 grid lg:grid-cols-12 gap-8 flex-1">
        <div className="lg:col-span-8 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">Featured Discussions</h2>
              <p className="text-sm text-muted-foreground">
                Top trending threads happening across the community right now
              </p>
            </div>
            <Link href="/feed" className="text-sm font-medium text-primary hover:underline">
              View all →
            </Link>
          </div>

          {featuredPosts.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground text-sm">
              Start the backend API and seed the database to see live featured discussions here, or{' '}
              <Link href="/feed" className="text-primary underline">
                open the community feed
              </Link>
              .
            </Card>
          ) : (
            <div className="space-y-3">
              {featuredPosts.map((post) => (
                <Link key={post.id} href={`/posts/${post.id}`} className="block group">
                  <Card className="p-5 hover:border-primary/40 hover:shadow-md transition-all">
                    <div className="flex items-center gap-2 mb-2 text-xs text-muted-foreground">
                      <Badge
                        variant="secondary"
                        style={{
                          borderLeft: `3px solid ${post.category.color}`,
                        }}
                      >
                        {post.category.name}
                      </Badge>
                      <span>·</span>
                      <span className="flex items-center gap-1.5">
                        <UserAvatar
                          src={post.author.avatarUrl}
                          name={post.author.displayName}
                          size="xs"
                        />
                        @{post.author.username}
                      </span>
                      <span>·</span>
                      <span>{formatRelativeTime(post.createdAt)}</span>
                    </div>
                    <h3 className="text-lg font-semibold group-hover:text-primary transition-colors">
                      {post.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-muted-foreground line-clamp-2">
                      {post.content.replace(/[#`*]/g, '')}
                    </p>
                    <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
                      <span>▲ {post.score} votes</span>
                      <span>{post.commentCount} comments</span>
                      <span>{post.viewCount} views</span>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Popular Communities
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {categories.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Categories will appear once the API is running.
                </p>
              ) : (
                categories.slice(0, 5).map((cat) => (
                  <Link
                    key={cat.id}
                    href={`/c/${cat.slug}`}
                    className="flex items-center justify-between rounded-lg p-2 hover:bg-muted transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{cat.name}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {cat.description}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="ml-2 shrink-0">
                      {cat._count?.posts ?? 0}
                    </Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Hash className="h-4 w-4 text-primary" />
                Trending Topics
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {tags.length === 0 ? (
                <p className="text-xs text-muted-foreground">No tags loaded yet.</p>
              ) : (
                tags.map((tag) => (
                  <Link key={tag.id} href={`/feed?tag=${tag.slug}`}>
                    <Badge variant="outline" className="hover:bg-accent cursor-pointer">
                      #{tag.name}
                    </Badge>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </aside>
      </section>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        NexusForum — Built with Next.js, NestJS, Prisma, PostgreSQL, Socket.IO, Redis, Meilisearch & MinIO.
      </footer>
    </div>
  );
}
