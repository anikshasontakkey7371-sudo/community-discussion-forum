'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, ShieldAlert, Trash2, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { FlagItem, PaginatedResponse, Tag, User } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';

interface ModLog {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string | null;
  actor: User;
  createdAt: string;
}

export default function ModerationPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [tab, setTab] = useState<'reports' | 'users' | 'tags' | 'logs'>('reports');
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [flags, setFlags] = useState<FlagItem[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [logs, setLogs] = useState<ModLog[]>([]);
  const [newTagName, setNewTagName] = useState('');

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const loadFlags = useCallback(async () => {
    if (!isStaff) return;
    const res = await apiFetch<PaginatedResponse<FlagItem>>(
      `/moderation/flags?status=${statusFilter}&limit=30`,
    );
    setFlags(res.items);
  }, [isStaff, statusFilter]);

  const loadAll = useCallback(async () => {
    if (!isStaff) return;
    await Promise.all([
      loadFlags(),
      apiFetch<PaginatedResponse<User>>('/users?limit=40').then((r) => setUsers(r.items)),
      apiFetch<Tag[]>('/tags?limit=50').then(setTags),
      apiFetch<PaginatedResponse<ModLog>>('/moderation/logs?limit=30').then((r) =>
        setLogs(r.items),
      ),
    ]).catch(() => undefined);
  }, [isStaff, loadFlags]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleResolve = async (
    id: string,
    status: 'APPROVED' | 'REJECTED',
    removeContent = false,
  ) => {
    try {
      await apiFetch(`/moderation/flags/${id}/resolve`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          removeContent,
          resolutionNote: removeContent
            ? 'Report approved and content removed'
            : `Report ${status.toLowerCase()}`,
        }),
      });
      toast({ title: `Report ${status.toLowerCase()}`, variant: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: (err as Error).message || 'Action failed', variant: 'error' });
    }
  };

  const handleUserStatus = async (
    userId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'BANNED',
  ) => {
    try {
      await apiFetch(`/moderation/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          suspendHours: status === 'SUSPENDED' ? 24 : undefined,
        }),
      });
      toast({ title: `User status updated to ${status}`, variant: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: (err as Error).message || 'Update failed', variant: 'error' });
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    try {
      await apiFetch('/tags', {
        method: 'POST',
        body: JSON.stringify({ name: newTagName.trim() }),
      });
      setNewTagName('');
      await loadAll();
      toast({ title: 'Tag created', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not create tag', variant: 'error' });
    }
  };

  const handleDeleteTag = async (id: string) => {
    try {
      await apiFetch(`/tags/${id}`, { method: 'DELETE' });
      await loadAll();
      toast({ title: 'Tag deleted' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Delete failed', variant: 'error' });
    }
  };

  if (authLoading) return <div className="container mx-auto py-8 text-sm">Loading...</div>;

  if (!isStaff) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-2">
          <ShieldAlert className="h-8 w-8 text-destructive mx-auto" />
          <h1 className="text-lg font-semibold">Moderator Access Required</h1>
          <p className="text-sm text-muted-foreground">
            This dashboard is restricted to community moderators and administrators.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-5xl py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" />
            Moderation Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Review reports, manage user sanctions, tags, and view moderation activity.
          </p>
        </div>
        <Link href="/admin">
          <Button variant="outline" size="sm">
            Open Admin Analytics →
          </Button>
        </Link>
      </div>

      <div className="flex flex-wrap gap-2 border-b pb-3">
        {[
          { key: 'reports', label: 'Reported Content' },
          { key: 'users', label: 'User Sanctions' },
          { key: 'tags', label: 'Manage Tags' },
          { key: 'logs', label: 'Activity Log' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as typeof tab)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
              tab === t.key
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {(['PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
              <Button
                key={s}
                size="sm"
                variant={statusFilter === s ? 'default' : 'outline'}
                onClick={() => setStatusFilter(s)}
              >
                {s}
              </Button>
            ))}
          </div>

          {flags.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              No {statusFilter.toLowerCase()} reports.
            </Card>
          ) : (
            <div className="space-y-3">
              {flags.map((flag) => (
                <Card key={flag.id} className="p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <Badge variant="warning">{flag.reason}</Badge>
                      <Badge variant="secondary">{flag.targetType}</Badge>
                      <span className="text-muted-foreground">
                        Reported by @{flag.reporter.username} · {formatRelativeTime(flag.createdAt)}
                      </span>
                    </div>
                    <Badge
                      variant={
                        flag.status === 'PENDING'
                          ? 'outline'
                          : flag.status === 'APPROVED'
                            ? 'success'
                            : 'secondary'
                      }
                    >
                      {flag.status}
                    </Badge>
                  </div>

                  {flag.details && <p className="text-sm">{flag.details}</p>}

                  <div className="rounded-lg border bg-muted/40 p-3 text-xs space-y-1">
                    {flag.post ? (
                      <>
                        <p className="font-semibold">Post: {flag.post.title}</p>
                        <p className="text-muted-foreground line-clamp-2">{flag.post.content}</p>
                        <Link
                          href={`/posts/${flag.post.id}`}
                          className="text-primary hover:underline inline-block pt-1"
                        >
                          Inspect Post →
                        </Link>
                      </>
                    ) : flag.comment ? (
                      <>
                        <p className="font-semibold">
                          Comment by @{flag.comment.author.username}
                        </p>
                        <p className="text-muted-foreground">{flag.comment.content}</p>
                        <Link
                          href={`/posts/${flag.comment.postId}`}
                          className="text-primary hover:underline inline-block pt-1"
                        >
                          Inspect Thread →
                        </Link>
                      </>
                    ) : null}
                  </div>

                  {flag.status === 'PENDING' && (
                    <div className="flex flex-wrap gap-2 justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResolve(flag.id, 'REJECTED', false)}
                        className="gap-1"
                      >
                        <X className="h-3.5 w-3.5" />
                        Dismiss Report
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleResolve(flag.id, 'APPROVED', false)}
                        className="gap-1"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve (Keep Content)
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleResolve(flag.id, 'APPROVED', true)}
                        className="gap-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Approve & Remove Content
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'users' && (
        <Card className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="text-left p-3">User</th>
                <th className="text-left p-3">Role</th>
                <th className="text-left p-3">Status</th>
                <th className="text-right p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <p className="font-medium">{u.displayName}</p>
                    <p className="text-xs text-muted-foreground">@{u.username}</p>
                  </td>
                  <td className="p-3">
                    <Badge variant="secondary">{u.role}</Badge>
                  </td>
                  <td className="p-3">
                    <Badge
                      variant={
                        u.status === 'ACTIVE'
                          ? 'success'
                          : u.status === 'SUSPENDED'
                            ? 'warning'
                            : 'destructive'
                      }
                    >
                      {u.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-right space-x-1.5">
                    {u.id !== user?.id && (
                      <>
                        {u.status !== 'ACTIVE' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleUserStatus(u.id, 'ACTIVE')}
                          >
                            Reactivate
                          </Button>
                        )}
                        {u.status !== 'SUSPENDED' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleUserStatus(u.id, 'SUSPENDED')}
                          >
                            Suspend 24h
                          </Button>
                        )}
                        {u.status !== 'BANNED' && (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleUserStatus(u.id, 'BANNED')}
                          >
                            Ban
                          </Button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === 'tags' && (
        <div className="space-y-4">
          <form onSubmit={handleCreateTag} className="flex gap-2 max-w-md">
            <Input
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="New tag name (e.g. graphql)"
            />
            <Button type="submit">Add Tag</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {tags.map((t) => (
              <Badge key={t.id} variant="secondary" className="gap-2 py-1.5 px-3 text-xs">
                #{t.name} ({t._count?.posts ?? 0})
                <button
                  type="button"
                  onClick={() => handleDeleteTag(t.id)}
                  className="hover:text-destructive"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>
        </div>
      )}

      {tab === 'logs' && (
        <div className="space-y-2.5">
          {logs.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              No moderation activity logged yet.
            </Card>
          ) : (
            logs.map((log) => (
              <Card key={log.id} className="p-3.5 flex items-center justify-between gap-3 text-sm">
                <div>
                  <span className="font-medium">@{log.actor.username}</span>{' '}
                  <Badge variant="outline" className="mx-1 text-[10px]">
                    {log.action}
                  </Badge>
                  <span className="text-muted-foreground text-xs">{log.details}</span>
                </div>
                <span className="text-xs text-muted-foreground shrink-0">
                  {formatRelativeTime(log.createdAt)}
                </span>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
