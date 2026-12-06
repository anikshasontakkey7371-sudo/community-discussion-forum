'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Edit2, Flag, Loader2, Reply, Trash2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRelativeTime } from '@/lib/utils';
import { CommentNode } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { MarkdownContent } from './MarkdownContent';
import { ReportDialog } from './ReportDialog';
import { VoteButtons } from './VoteButtons';

interface CommentTreeProps {
  postId: string;
  comments: CommentNode[];
  onRefresh: () => Promise<void>;
  depth?: number;
}

export function CommentTree({
  postId,
  comments,
  onRefresh,
  depth = 0,
}: CommentTreeProps) {
  return (
    <div className={depth > 0 ? 'ml-4 sm:ml-7 pl-3 sm:pl-4 border-l-2 border-border/70 space-y-4' : 'space-y-4'}>
      {comments.map((comment) => (
        <CommentItem
          key={comment.id}
          postId={postId}
          comment={comment}
          onRefresh={onRefresh}
          depth={depth}
        />
      ))}
    </div>
  );
}

function CommentItem({
  postId,
  comment,
  onRefresh,
  depth,
}: {
  postId: string;
  comment: CommentNode;
  onRefresh: () => Promise<void>;
  depth: number;
}) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(comment.content);
  const [submitting, setSubmitting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const canModify =
    user &&
    !comment.isRemoved &&
    (user.id === comment.authorId || user.role === 'ADMIN' || user.role === 'MODERATOR');

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: replyText, parentId: comment.id }),
      });
      setReplyText('');
      setReplyOpen(false);
      await onRefresh();
    } catch (err) {
      toast({ title: (err as Error).message || 'Failed to reply', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editText.trim()) return;
    setSubmitting(true);
    try {
      await apiFetch(`/comments/${comment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: editText }),
      });
      setEditing(false);
      await onRefresh();
    } catch (err) {
      toast({ title: (err as Error).message || 'Failed to update comment', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      await apiFetch(`/comments/${comment.id}`, { method: 'DELETE' });
      toast({ title: 'Comment removed' });
      await onRefresh();
    } catch (err) {
      toast({ title: (err as Error).message || 'Failed to delete comment', variant: 'error' });
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border bg-card/70 p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Link
              href={`/u/${comment.author.username}`}
              className="flex items-center gap-2 font-medium hover:text-primary"
            >
              <UserAvatar
                src={comment.author.avatarUrl}
                name={comment.author.displayName}
                size="xs"
              />
              <span>{comment.author.displayName}</span>
              <span className="text-muted-foreground font-normal">
                @{comment.author.username}
              </span>
            </Link>
            {comment.author.role !== 'MEMBER' && (
              <Badge variant="secondary" className="text-[10px]">
                {comment.author.role}
              </Badge>
            )}
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">{formatRelativeTime(comment.createdAt)}</span>
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleEdit} className="space-y-2">
            <Textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save
              </Button>
            </div>
          </form>
        ) : (
          <MarkdownContent
            content={comment.content}
            className={comment.isRemoved ? 'italic text-muted-foreground' : undefined}
          />
        )}

        {!comment.isRemoved && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <VoteButtons
              targetType="comment"
              targetId={comment.id}
              initialScore={comment.score}
              initialUserVote={comment.userVote}
            />

            {user && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => setReplyOpen((v) => !v)}
              >
                <Reply className="h-3.5 w-3.5" />
                Reply
              </Button>
            )}

            {canModify && (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground"
                  onClick={() => setEditing((v) => !v)}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={handleDelete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </>
            )}

            {user && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive ml-auto"
                onClick={() => setReportOpen(true)}
                title="Report comment"
              >
                <Flag className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        )}

        {replyOpen && (
          <form onSubmit={handleReply} className="pt-2 space-y-2">
            <Textarea
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to @${comment.author.username} (supports Markdown & @mentions)...`}
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={() => setReplyOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Post Reply
              </Button>
            </div>
          </form>
        )}
      </div>

      {comment.replies && comment.replies.length > 0 && (
        <CommentTree
          postId={postId}
          comments={comment.replies}
          onRefresh={onRefresh}
          depth={depth + 1}
        />
      )}

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="COMMENT"
        targetId={comment.id}
      />
    </div>
  );
}
