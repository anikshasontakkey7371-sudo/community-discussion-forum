import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MarkdownContent } from '@/components/forum/MarkdownContent';
import { VoteButtons } from '@/components/forum/VoteButtons';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

describe('Forum Components', () => {
  it('renders MarkdownContent with @mention links', () => {
    render(<MarkdownContent content="Hello **world** from @alice_dev" />);
    expect(screen.getByText('world')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: '@alice_dev' });
    expect(link).toHaveAttribute('href', '/u/alice_dev');
  });

  it('renders VoteButtons with initial score', () => {
    render(<VoteButtons targetType="post" targetId="p1" initialScore={42} />);
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByLabelText('Upvote')).toBeInTheDocument();
    expect(screen.getByLabelText('Downvote')).toBeInTheDocument();
  });
});
