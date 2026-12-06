'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useSocket } from '@/lib/socket-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { NotificationItem } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth();
  const { setUnreadNotifications } = useSocket();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
        '/notifications?limit=40',
      );
      setItems(data.items);
      setUnreadNotifications(data.unreadCount);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [user, setUnreadNotifications]);

  useEffect(() => {
    if (user) loadNotifications();
    else setLoading(false);
  }, [user, loadNotifications]);

  const markOne = async (id: string) => {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' });
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadNotifications((c) => Math.max(0, c - 1));
  };

  const markAll = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' });
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNotifications(0);
  };

  if (authLoading || loading) {
    return <div className="container mx-auto py-8 text-sm">Loading notifications...</div>;
  }

  if (!user) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-3">
          <p className="font-semibold">Sign in to view notifications</p>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-3xl py-6 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Bell className="h-5 w-5 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
        </div>
        <Button variant="outline" size="sm" onClick={markAll} className="gap-1.5">
          <CheckCheck className="h-4 w-4" />
          Mark all as read
        </Button>
      </div>

      {items.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No notifications yet. Replies, @mentions, and direct messages will appear here.
        </Card>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <Card
              key={n.id}
              className={cn(
                'p-4 flex items-start justify-between gap-4 transition-colors',
                !n.isRead && 'border-primary/40 bg-primary/5',
              )}
            >
              <Link
                href={n.link || '/feed'}
                onClick={() => !n.isRead && markOne(n.id)}
                className="flex-1 min-w-0 space-y-1"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-[10px]">
                    {n.type}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
                <p className="font-medium text-sm">{n.title}</p>
                <p className="text-xs text-muted-foreground">{n.body}</p>
              </Link>
              {!n.isRead && (
                <Button variant="ghost" size="sm" onClick={() => markOne(n.id)} className="text-xs">
                  Mark read
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
