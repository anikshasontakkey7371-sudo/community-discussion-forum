'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bookmark,
  Edit2,
  FileText,
  Flag,
  Loader2,
  MessageSquare,
  Share2,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { CommentNode, Post } from '@/types';
import { CommentTree } from '@/components/forum/CommentTree';
import { MarkdownContent } from '@/components/forum/MarkdownContent';
import { ReportDialog } from '@/components/forum/ReportDialog';
import { VoteButtons } from '@/components/forum/VoteButtons';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';

export default function PostDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<CommentNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const postData = await apiFetch<Post>(`/posts/${params.id}`);
      setPost(postData);
      const commentTree = await apiFetch<CommentNode[]>(`/posts/${postData.id}/comments`);
      setComments(commentTree);
    } catch {
      setPost(null);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!post || !newComment.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/posts/${post.id}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: newComment }),
      });
      setNewComment('');
      toast({ title: 'Comment added', variant: 'success' });
      await loadData();
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not post comment', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookmark = async () => {
    if (!post || !user) return;
    const res = await apiFetch<{ bookmarked: boolean }>(`/posts/${post.id}/bookmark`, {
      method: 'POST',
    });
    setPost((prev) => (prev ? { ...prev, isBookmarked: res.bookmarked } : prev));
    toast({ title: res.bookmarked ? 'Saved to bookmarks' : 'Removed from bookmarks' });
  };

  const handleDeletePost = async () => {
    if (!post) return;
    try {
      await apiFetch(`/posts/${post.id}`, { method: 'DELETE' });
      toast({ title: 'Discussion deleted' });
      router.push('/feed');
    } catch (err) {
      toast({ title: (err as Error).message || 'Delete failed', variant: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto max-w-4xl py-6 space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="container mx-auto max-w-4xl py-12 text-center space-y-3">
        <p className="text-lg font-semibold">Discussion not found</p>
        <Link href="/feed">
          <Button variant="outline">Back to Community Feed</Button>
        </Link>
      </div>
    );
  }

  const canModify =
    user && (user.id === post.authorId || user.role === 'ADMIN' || user.role === 'MODERATOR');

  return (
    <div className="container mx-auto max-w-4xl py-6 space-y-6">
      <Link
        href="/feed"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to feed
      </Link>

      <Card className="p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Link href={`/c/${post.category.slug}`}>
              <Badge
                variant="secondary"
                style={{ borderLeft: `3px solid ${post.category.color}` }}
              >
                {post.category.name}
              </Badge>
            </Link>
            <span>·</span>
            <Link
              href={`/u/${post.author.username}`}
              className="flex items-center gap-2 font-medium text-foreground hover:text-primary"
            >
              <UserAvatar
                src={post.author.avatarUrl}
                name={post.author.displayName}
                size="xs"
              />
              {post.author.displayName}
              <span className="text-muted-foreground font-normal">@{post.author.username}</span>
            </Link>
            <span>·</span>
            <span>{formatRelativeTime(post.createdAt)}</span>
          </div>

          {canModify && (
            <div className="flex items-center gap-1.5">
              <Link href={`/posts/${post.id}/edit`}>
                <Button size="sm" variant="outline" className="h-8 gap-1">
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit
                </Button>
              </Link>
              <Button
                size="sm"
                variant="outline"
                className="h-8 gap-1 text-destructive hover:bg-destructive/10"
                onClick={handleDeletePost}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            </div>
          )}
        </div>

        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{post.title}</h1>

        <MarkdownContent content={post.content} />

        {Array.isArray(post.attachments) && post.attachments.length > 0 && (
          <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Attachments
            </p>
            <div className="flex flex-wrap gap-2">
              {post.attachments.map((att, idx) => (
                <a
                  key={`${att.url}-${idx}`}
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-xs hover:border-primary transition-colors"
                >
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  {att.filename}
                </a>
              ))}
            </div>
          </div>
        )}

        {post.tags && post.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {post.tags.map((t) => (
              <Link key={t.id} href={`/feed?tag=${t.slug}`}>
                <Badge variant="outline">#{t.name}</Badge>
              </Link>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
          <div className="flex items-center gap-3">
            <VoteButtons
              targetType="post"
              targetId={post.id}
              initialScore={post.score}
              initialUserVote={post.userVote}
            />
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <MessageSquare className="h-4 w-4" />
              {post.commentCount} comments
            </span>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <Button variant="ghost" size="sm" onClick={handleBookmark} className="gap-1.5">
                <Bookmark className={cn('h-4 w-4', post.isBookmarked && 'fill-current text-primary')} />
                {post.isBookmarked ? 'Saved' : 'Save'}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await navigator.clipboard?.writeText(window.location.href).catch(() => undefined);
                toast({ title: 'Link copied!' });
              }}
              className="gap-1.5"
            >
              <Share2 className="h-4 w-4" />
              Share
            </Button>
            {user && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setReportOpen(true)}
                className="gap-1.5 text-muted-foreground hover:text-destructive"
              >
                <Flag className="h-4 w-4" />
                Report
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Comment Composer */}
      <Card className="p-5 space-y-3">
        <h2 className="text-base font-semibold">Discussion ({post.commentCount})</h2>
        {user ? (
          <form onSubmit={handleCommentSubmit} className="space-y-3">
            <Textarea
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Write a thoughtful reply... Supports Markdown and @username mentions"
              rows={3}
            />
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={submitting || !newComment.trim()}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Post Comment
              </Button>
            </div>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            <Link href="/login" className="text-primary font-medium hover:underline">
              Sign in
            </Link>{' '}
            to join the discussion.
          </p>
        )}
      </Card>

      {/* Threaded Comments */}
      {comments.length > 0 ? (
        <CommentTree postId={post.id} comments={comments} onRefresh={loadData} />
      ) : (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No replies yet. Start the conversation above!
        </Card>
      )}

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="POST"
        targetId={post.id}
      />
    </div>
  );
}
