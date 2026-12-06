'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  FolderPlus,
  LayoutDashboard,
  MessageSquare,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatRelativeTime } from '@/lib/utils';
import { Category, PaginatedResponse, Role, User } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';

interface AdminStats {
  totals: {
    users: number;
    posts: number;
    comments: number;
    messages: number;
    activeUsers: number;
    pendingReports: number;
  };
  activitySeries: Array<{ date: string; posts: number; messages: number }>;
  categoryBreakdown: Array<{
    id: string;
    name: string;
    slug: string;
    color: string;
    postCount: number;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    details?: string | null;
    actor: User;
    createdAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catColor, setCatColor] = useState('#6366f1');

  const isStaff = user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const loadDashboard = useCallback(async () => {
    if (!isStaff) return;
    try {
      const [statsRes, usersRes, catsRes] = await Promise.all([
        apiFetch<AdminStats>('/moderation/admin/stats'),
        apiFetch<PaginatedResponse<User>>('/users?limit=30'),
        apiFetch<Category[]>('/categories?includeArchived=true'),
      ]);
      setStats(statsRes);
      setUsers(usersRes.items);
      setCategories(catsRes);
    } catch {
      // handled gracefully
    }
  }, [isStaff]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleRoleChange = async (userId: string, role: Role) => {
    try {
      await apiFetch(`/moderation/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      toast({ title: `Role updated to ${role}`, variant: 'success' });
      await loadDashboard();
    } catch (err) {
      toast({ title: (err as Error).message || 'Role update failed', variant: 'error' });
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || !catDesc.trim()) return;
    try {
      await apiFetch('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: catName, description: catDesc, color: catColor }),
      });
      setCatName('');
      setCatDesc('');
      toast({ title: 'Category created', variant: 'success' });
      await loadDashboard();
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not create category', variant: 'error' });
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await apiFetch(`/categories/${id}`, { method: 'DELETE' });
      toast({ title: 'Category removed/archived' });
      await loadDashboard();
    } catch (err) {
      toast({ title: (err as Error).message || 'Action failed', variant: 'error' });
    }
  };

  if (authLoading) return <div className="container mx-auto py-8 text-sm">Loading...</div>;

  if (!isStaff) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-2">
          <ShieldAlert className="h-8 w-8 text-destructive mx-auto" />
          <h1 className="text-lg font-semibold">Admin / Staff Access Required</h1>
          <p className="text-sm text-muted-foreground">
            Sign in with an Admin or Moderator account to view platform analytics.
          </p>
        </Card>
      </div>
    );
  }

  const maxSeriesValue = Math.max(
    1,
    ...(stats?.activitySeries.map((d) => Math.max(d.posts, d.messages)) ?? [1]),
  );

  return (
    <div className="container mx-auto max-w-6xl py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-muted-foreground">
            Platform health, community growth charts, user roles, and category management.
          </p>
        </div>
        <Link href="/moderation">
          <Button variant="outline" size="sm" className="gap-1.5">
            <ShieldAlert className="h-4 w-4" />
            Moderation Queue ({stats?.totals.pendingReports ?? 0})
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          {[
            { label: 'Total Users', value: stats.totals.users, icon: Users },
            { label: 'Active Users (7d)', value: stats.totals.activeUsers, icon: Activity },
            { label: 'Total Posts', value: stats.totals.posts, icon: MessageSquare },
            { label: 'Total Comments', value: stats.totals.comments, icon: MessageSquare },
            { label: 'Chat Messages', value: stats.totals.messages, icon: MessageSquare },
            { label: 'Pending Reports', value: stats.totals.pendingReports, icon: ShieldAlert },
          ].map((kpi) => {
            const Icon = kpi.icon;
            return (
              <Card key={kpi.label} className="p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{kpi.label}</span>
                  <Icon className="h-3.5 w-3.5 text-primary" />
                </div>
                <p className="text-2xl font-bold tabular-nums">{kpi.value}</p>
              </Card>
            );
          })}
        </div>
      )}

      {/* Charts Row */}
      {stats && (
        <div className="grid lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-8">
            <CardHeader>
              <CardTitle className="text-base">
                14-Day Activity (Posts vs Chat Messages)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-52 flex items-end gap-2 pt-4">
                {stats.activitySeries.map((day) => {
                  const postH = Math.round((day.posts / maxSeriesValue) * 100);
                  const msgH = Math.round((day.messages / maxSeriesValue) * 100);
                  return (
                    <div
                      key={day.date}
                      className="flex-1 flex flex-col items-center gap-1.5 min-w-0"
                      title={`${day.date}: ${day.posts} posts, ${day.messages} messages`}
                    >
                      <div className="w-full h-36 flex items-end justify-center gap-1">
                        <div
                          className="w-2.5 sm:w-3 rounded-t bg-primary transition-all"
                          style={{ height: `${Math.max(postH, day.posts > 0 ? 8 : 2)}%` }}
                        />
                        <div
                          className="w-2.5 sm:w-3 rounded-t bg-emerald-500/80 transition-all"
                          style={{ height: `${Math.max(msgH, day.messages > 0 ? 8 : 2)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground truncate w-full text-center">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground pt-3 border-t mt-3">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                  Posts
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/80" />
                  Chat Messages
                </span>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-base">Posts by Category</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {stats.categoryBreakdown.map((cat) => {
                const maxCat = Math.max(1, ...stats.categoryBreakdown.map((c) => c.postCount));
                const pct = Math.round((cat.postCount / maxCat) * 100);
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium truncate">{cat.name}</span>
                      <span className="text-muted-foreground">{cat.postCount}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* User Management & Category Management */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">User Management</CardTitle>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="text-left p-3">Member</th>
                  <th className="text-left p-3">Rep</th>
                  <th className="text-left p-3">Status</th>
                  <th className="text-right p-3">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3">
                      <Link href={`/u/${u.username}`} className="font-medium hover:text-primary">
                        {u.displayName}
                      </Link>
                      <p className="text-xs text-muted-foreground">@{u.username}</p>
                    </td>
                    <td className="p-3 text-xs font-medium">{u.reputation}</td>
                    <td className="p-3">
                      <Badge variant={u.status === 'ACTIVE' ? 'success' : 'destructive'}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="p-3 text-right">
                      {user?.role === 'ADMIN' ? (
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value as Role)}
                          className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                          disabled={u.id === user.id}
                        >
                          <option value="MEMBER">MEMBER</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      ) : (
                        <Badge variant="secondary">{u.role}</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-primary" />
              Category Management
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleCreateCategory} className="space-y-3 border-b pb-4">
              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-3 space-y-1">
                  <Label className="text-xs">Name</Label>
                  <Input
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="AI & Agents"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Color</Label>
                  <Input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="p-1 h-9"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Description</Label>
                <Input
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short description of this category"
                  required
                />
              </div>
              <Button type="submit" size="sm" className="w-full">
                Create Category
              </Button>
            </form>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-lg border p-2.5 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="truncate font-medium">{c.name}</span>
                    {c.isArchived && <Badge variant="secondary">Archived</Badge>}
                  </div>
                  {user?.role === 'ADMIN' && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => handleDeleteCategory(c.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Moderation Activity */}
      {stats && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Platform & Moderation Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {stats.recentActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground">No recent moderation events.</p>
            ) : (
              stats.recentActivity.map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between text-xs border-b last:border-0 pb-2"
                >
                  <span>
                    <strong>@{act.actor.username}</strong> · {act.action} —{' '}
                    <span className="text-muted-foreground">{act.details}</span>
                  </span>
                  <span className="text-muted-foreground">
                    {formatRelativeTime(act.createdAt)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
