'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bookmark,
  Flag,
  MessageSquare,
  Paperclip,
  Pin,
  Share2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { Post } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { ReportDialog } from './ReportDialog';
import { VoteButtons } from './VoteButtons';

export function PostCard({ post }: { post: Post }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [bookmarked, setBookmarked] = useState(Boolean(post.isBookmarked));
  const [reportOpen, setReportOpen] = useState(false);

  const handleBookmark = async () => {
    if (!user) {
      toast({ title: 'Sign in to bookmark discussions' });
      router.push('/login');
      return;
    }
    const prev = bookmarked;
    setBookmarked(!prev);
    try {
      const res = await apiFetch<{ bookmarked: boolean }>(`/posts/${post.id}/bookmark`, {
        method: 'POST',
      });
      setBookmarked(res.bookmarked);
      toast({
        title: res.bookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks',
      });
    } catch {
      setBookmarked(prev);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/posts/${post.id}`;
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    toast({ title: 'Discussion link copied to clipboard' });
  };

  const excerpt = post.content.replace(/[#`*>\[\]]/g, '').slice(0, 220);

  return (
    <>
      <Card className="p-4 sm:p-5 hover:border-primary/35 transition-all">
        <div className="flex gap-3 sm:gap-4">
          <div className="hidden sm:block pt-0.5">
            <VoteButtons
              targetType="post"
              targetId={post.id}
              initialScore={post.score}
              initialUserVote={post.userVote}
              orientation="vertical"
            />
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Link href={`/c/${post.category.slug}`}>
                <Badge
                  variant="secondary"
                  className="hover:bg-accent cursor-pointer"
                  style={{ borderLeft: `3px solid ${post.category.color}` }}
                >
                  {post.category.name}
                </Badge>
              </Link>
              {post.isPinned && (
                <Badge variant="default" className="gap-1">
                  <Pin className="h-3 w-3" />
                  Pinned
                </Badge>
              )}
              <span>·</span>
              <Link
                href={`/u/${post.author.username}`}
                className="inline-flex items-center gap-1.5 hover:text-foreground font-medium"
              >
                <UserAvatar
                  src={post.author.avatarUrl}
                  name={post.author.displayName}
                  size="xs"
                />
                {post.author.displayName}
                <span className="text-muted-foreground font-normal">
                  @{post.author.username}
                </span>
              </Link>
              <span>·</span>
              <span>{formatRelativeTime(post.createdAt)}</span>
            </div>

            <Link href={`/posts/${post.id}`} className="block group">
              <h2 className="text-base sm:text-lg font-semibold leading-snug group-hover:text-primary transition-colors">
                {post.title}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{excerpt}</p>
            </Link>

            {post.tags && post.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {post.tags.map((tag) => (
                  <Link key={tag.id} href={`/feed?tag=${tag.slug}`}>
                    <Badge variant="outline" className="text-[11px] hover:bg-muted">
                      #{tag.name}
                    </Badge>
                  </Link>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 sm:gap-3 text-xs text-muted-foreground">
                <div className="sm:hidden">
                  <VoteButtons
                    targetType="post"
                    targetId={post.id}
                    initialScore={post.score}
                    initialUserVote={post.userVote}
                  />
                </div>
                <Link
                  href={`/posts/${post.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-muted hover:text-foreground transition-colors"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>{post.commentCount} comments</span>
                </Link>
                {Array.isArray(post.attachments) && post.attachments.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Paperclip className="h-3.5 w-3.5" />
                    {post.attachments.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleBookmark}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs transition-colors hover:bg-muted',
                    bookmarked ? 'text-primary font-medium' : 'text-muted-foreground',
                  )}
                >
                  <Bookmark className={cn('h-3.5 w-3.5', bookmarked && 'fill-current')} />
                  <span className="hidden sm:inline">{bookmarked ? 'Saved' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Share</span>
                </button>
                {user && (
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                    title="Report post"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </Card>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="POST"
        targetId={post.id}
      />
    </>
  );
}
