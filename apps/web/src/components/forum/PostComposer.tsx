'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, FileText, ImagePlus, Loader2, X } from 'lucide-react';
import { apiFetch, uploadAttachment } from '@/lib/api';
import { Attachment, Category, Post } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { MarkdownContent } from './MarkdownContent';

interface PostComposerProps {
  mode: 'create' | 'edit';
  initialPost?: Post;
}

export function PostComposer({ mode, initialPost }: PostComposerProps) {
  const router = useRouter();
  const { toast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState(initialPost?.title || '');
  const [content, setContent] = useState(initialPost?.content || '');
  const [categoryId, setCategoryId] = useState(initialPost?.categoryId || '');
  const [tagInput, setTagInput] = useState(
    initialPost?.tags?.map((t) => t.name).join(', ') || '',
  );
  const [attachments, setAttachments] = useState<Attachment[]>(
    Array.isArray(initialPost?.attachments) ? initialPost.attachments : [],
  );
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<Category[]>('/categories', { skipAuth: true })
      .then((cats) => {
        setCategories(cats);
        if (!categoryId && cats.length > 0) {
          setCategoryId(cats[0].id);
        }
      })
      .catch(() => undefined);
  }, [categoryId]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadAttachment(file);
      setAttachments((prev) => [...prev, uploaded]);
      if (uploaded.isImage) {
        setContent((prev) => `${prev}\n\n![${uploaded.filename}](${uploaded.url})`);
      }
      toast({ title: 'Attachment uploaded', variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Upload failed', variant: 'error' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || !categoryId) return;

    const tags = tagInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    setSubmitting(true);
    try {
      if (mode === 'create') {
        const created = await apiFetch<Post>('/posts', {
          method: 'POST',
          body: JSON.stringify({ title, content, categoryId, tags, attachments }),
        });
        toast({ title: 'Discussion published!', variant: 'success' });
        router.push(`/posts/${created.id}`);
      } else if (initialPost) {
        await apiFetch<Post>(`/posts/${initialPost.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ title, content, categoryId, tags, attachments }),
        });
        toast({ title: 'Discussion updated!', variant: 'success' });
        router.push(`/posts/${initialPost.id}`);
      }
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not save discussion', variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-3xl mx-auto">
      <CardHeader>
        <CardTitle>
          {mode === 'create' ? 'Start a New Discussion' : 'Edit Discussion'}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="post-category">Category</Label>
              <select
                id="post-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm"
                required
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="post-tags">Tags (comma separated, up to 5)</Label>
              <Input
                id="post-tags"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="nextjs, nestjs, architecture"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="post-title">Title</Label>
            <Input
              id="post-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Write a clear, descriptive discussion title..."
              minLength={5}
              maxLength={180}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="post-content">Content (Markdown supported)</Label>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium hover:bg-muted transition-colors">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    Attach File / Image
                  </span>
                  <input type="file" className="hidden" onChange={handleFileUpload} />
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant={preview ? 'default' : 'outline'}
                  onClick={() => setPreview((v) => !v)}
                  className="h-7 gap-1 text-xs"
                >
                  <Eye className="h-3.5 w-3.5" />
                  {preview ? 'Write' : 'Preview'}
                </Button>
              </div>
            </div>

            {preview ? (
              <div className="min-h-[240px] rounded-xl border bg-muted/20 p-4">
                {content.trim() ? (
                  <MarkdownContent content={content} />
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>
                )}
              </div>
            ) : (
              <Textarea
                id="post-content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Share your thoughts, code snippets (```ts), or questions. Use @username to mention members."
                rows={11}
                minLength={10}
                required
              />
            )}
          </div>

          {attachments.length > 0 && (
            <div className="space-y-1.5">
              <Label>Attachments</Label>
              <div className="flex flex-wrap gap-2">
                {attachments.map((att, idx) => (
                  <Badge key={`${att.url}-${idx}`} variant="secondary" className="gap-1.5 py-1">
                    <FileText className="h-3 w-3" />
                    <span className="max-w-[180px] truncate">{att.filename}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, i) => i !== idx))
                      }
                    >
                      <X className="h-3 w-3 hover:text-destructive" />
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'create' ? 'Publish Discussion' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
