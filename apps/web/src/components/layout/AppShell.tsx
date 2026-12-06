'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Bookmark,
  Flame,
  Hash,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useSocket } from '@/lib/socket-context';
import { cn } from '@/lib/utils';
import { Category, NotificationItem } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ThemeToggle } from './ThemeToggle';

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { unreadNotifications, setUnreadNotifications, connected, onlineUserIds } = useSocket();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);

  useEffect(() => {
    apiFetch<Category[]>('/categories', { skipAuth: true })
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        router.push('/search');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [router]);

  const handleOpenNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next && user) {
      try {
        const data = await apiFetch<{ items: NotificationItem[]; unreadCount: number }>(
          '/notifications?limit=6',
        );
        setRecentNotifs(data.items);
        setUnreadNotifications(data.unreadCount);
      } catch {
        // ignore
      }
    }
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' }).catch(() => undefined);
    setUnreadNotifications(0);
    setRecentNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
    setMobileMenuOpen(false);
  };

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const navLinks = [
    { href: '/feed', label: 'Community Feed', icon: Flame },
    { href: '/chat', label: 'Real-Time Chat', icon: MessageSquare },
    { href: '/search', label: 'Explore & Search', icon: Search },
    ...(user
      ? [
          {
            href: '/notifications',
            label: 'Notifications',
            icon: Bell,
            badge: unreadNotifications,
          },
          { href: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
        ]
      : []),
    ...(isStaff
      ? [
          { href: '/moderation', label: 'Moderation', icon: ShieldAlert },
          { href: '/admin', label: 'Admin Dashboard', icon: LayoutDashboard },
        ]
      : []),
  ];

  const SidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between px-4 border-b">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <span className="text-base">NexusForum</span>
        </Link>
        <button
          className="lg:hidden text-muted-foreground hover:text-foreground"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
            Navigation
          </p>
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge ? (
                  <Badge variant="default" className="h-5 px-1.5 text-[10px]">
                    {item.badge > 99 ? '99+' : item.badge}
                  </Badge>
                ) : null}
              </Link>
            );
          })}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between px-3 mb-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Communities
            </p>
            <span className="text-[11px] text-muted-foreground">{categories.length}</span>
          </div>
          {categories.map((cat) => {
            const active = pathname === `/c/${cat.slug}`;
            return (
              <Link
                key={cat.id}
                href={`/c/${cat.slug}`}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-1.5 text-sm transition-colors',
                  active
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="truncate">{cat.name}</span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {cat._count?.posts ?? 0}
                </span>
              </Link>
            );
          })}
        </div>

        {user && (
          <div className="rounded-xl border bg-muted/40 p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium flex items-center gap-1.5">
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    connected ? 'bg-emerald-500' : 'bg-amber-500',
                  )}
                />
                {connected ? 'Live connected' : 'Connecting...'}
              </span>
              <span className="text-muted-foreground">
                {Math.max(onlineUserIds.size, connected ? 1 : 0)} online
              </span>
            </div>
            <p className="text-muted-foreground text-[11px]">
              Real-time chat & notifications active via Socket.IO
            </p>
          </div>
        )}
      </div>

      <div className="border-t p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/50 p-2">
            <Link
              href={`/u/${user.username}`}
              className="flex items-center gap-2.5 min-w-0 flex-1 hover:opacity-90"
            >
              <UserAvatar src={user.avatarUrl} name={user.displayName} size="sm" isOnline />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium leading-tight">{user.displayName}</p>
                <p className="truncate text-xs text-muted-foreground">@{user.username}</p>
              </div>
            </Link>
            <div className="flex items-center gap-1 shrink-0">
              <Link href="/settings/profile" title="Profile settings">
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <Settings className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive"
                title="Log out"
                onClick={async () => {
                  await logout();
                  router.push('/login');
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Link href="/login">
              <Button variant="outline" className="w-full" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/register">
              <Button className="w-full" size="sm">
                Sign up
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r bg-card/70 backdrop-blur-sm sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-card h-full border-r shadow-xl z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b bg-background/85 backdrop-blur-md px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 max-w-xl">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden shrink-0"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </Button>

            <form onSubmit={handleSearchSubmit} className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search posts, comments, users, tags... (Ctrl+K)"
                className="pl-9 pr-12 bg-muted/50 border-transparent focus-visible:bg-background focus-visible:border-input"
              />
              <kbd className="hidden sm:inline-flex absolute right-2.5 top-1/2 -translate-y-1/2 items-center rounded border bg-background px-1.5 text-[10px] font-mono text-muted-foreground">
                ⌘K
              </kbd>
            </form>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <Link href="/posts/new">
                <Button size="sm" className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">New Post</span>
                </Button>
              </Link>
            )}

            <ThemeToggle />

            {user ? (
              <div className="relative">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleOpenNotifications}
                  aria-label="Notifications"
                  className="relative"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </Button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl border bg-popover p-3 shadow-xl z-50">
                    <div className="flex items-center justify-between pb-2 border-b">
                      <span className="text-sm font-semibold">Notifications</span>
                      <button
                        onClick={handleMarkAllRead}
                        className="text-xs text-primary hover:underline"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y">
                      {recentNotifs.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                          You&apos;re all caught up!
                        </p>
                      ) : (
                        recentNotifs.map((n) => (
                          <Link
                            key={n.id}
                            href={n.link || '/notifications'}
                            onClick={() => setNotifOpen(false)}
                            className={cn(
                              'block py-2.5 px-2 rounded-lg hover:bg-muted/70 transition-colors',
                              !n.isRead && 'bg-primary/5',
                            )}
                          >
                            <p className="text-xs font-medium">{n.title}</p>
                            <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                              {n.body}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                    <Link
                      href="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="mt-2 block text-center text-xs font-medium text-primary hover:underline pt-2 border-t"
                    >
                      View all notifications
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <Link href="/login">
                <Button variant="outline" size="sm" className="gap-1.5">
                  <UserIcon className="h-3.5 w-3.5" />
                  Sign in
                </Button>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
