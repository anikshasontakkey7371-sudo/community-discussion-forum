'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Upload } from 'lucide-react';
import { apiFetch, uploadAttachment } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { User } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';

export default function EditProfilePage() {
  const { user, setUser, loading } = useAuth();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setBio(user.bio || '');
      setAvatarUrl(user.avatarUrl || '');
    }
  }, [user]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadAttachment(file);
      setAvatarUrl(uploaded.url);
      toast({ title: 'Avatar uploaded!', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Upload failed', variant: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<User>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio, avatarUrl }),
      });
      setUser((prev) => (prev ? { ...prev, ...updated } : updated));
      toast({ title: 'Profile updated!', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Save failed', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="container mx-auto py-8 text-sm">Loading...</div>;
  if (!user) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-3">
          <p className="font-semibold">Sign in to edit your profile</p>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-2xl py-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile Settings</CardTitle>
          <CardDescription>
            Customize how your profile appears across discussions and chat channels.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex items-center gap-4">
              <UserAvatar src={avatarUrl} name={displayName} size="xl" />
              <div className="space-y-2">
                <label className="cursor-pointer inline-block">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-muted">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Change Photo
                  </span>
                  <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
                </label>
                <p className="text-xs text-muted-foreground">@{user.username}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="displayName">Display Name</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bio">Bio</Label>
              <Textarea
                id="bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                rows={4}
                placeholder="Share what you're working on..."
              />
            </div>

            <div className="flex justify-between items-center pt-2">
              <Link href={`/u/${user.username}`} className="text-sm text-primary hover:underline">
                View Public Profile →
              </Link>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
