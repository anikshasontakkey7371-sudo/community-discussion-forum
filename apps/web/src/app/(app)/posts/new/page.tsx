'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { PostComposer } from '@/components/forum/PostComposer';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export default function NewPostPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="container mx-auto py-8 text-sm">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="container mx-auto max-w-lg py-12">
        <Card className="p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold">Sign in required</h1>
          <p className="text-sm text-muted-foreground">
            Please sign in to create a new discussion thread.
          </p>
          <Link href="/login">
            <Button>Go to Login</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-6">
      <PostComposer mode="create" />
    </div>
  );
}
