import * as React from 'react';
import { cn, getInitials } from '@/lib/utils';

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  className?: string;
}

const sizeMap = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-20 w-20 text-xl',
};

export function UserAvatar({
  src,
  name,
  size = 'md',
  isOnline,
  className,
}: AvatarProps) {
  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={name || 'User avatar'}
          className={cn(
            'rounded-full object-cover border border-border/80 bg-muted',
            sizeMap[size],
          )}
        />
      ) : (
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-primary/15 text-primary font-semibold border border-primary/20',
            sizeMap[size],
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {isOnline !== undefined && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={cn(
            'absolute bottom-0 right-0 block rounded-full ring-2 ring-card',
            size === 'xs' || size === 'sm' ? 'h-2 w-2' : 'h-2.5 w-2.5',
            isOnline ? 'bg-emerald-500' : 'bg-muted-foreground/40',
          )}
        />
      )}
    </div>
  );
}
