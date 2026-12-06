'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { Post } from '@/types';
import { PostComposer } from '@/components/forum/PostComposer';

export default function EditPostPage() {
  const params = useParams<{ id: string }>();
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Post>(`/posts/${params.id}`)
      .then(setPost)
      .catch(() => setPost(null))
      .finally(() => setLoading(false));
  }, [params.id]);

  if (loading) return <div className="container mx-auto py-8 text-sm">Loading discussion...</div>;
  if (!post) return <div className="container mx-auto py-8 text-sm">Discussion not found.</div>;

  return (
    <div className="container mx-auto py-6">
      <PostComposer mode="edit" initialPost={post} />
    </div>
  );
}
