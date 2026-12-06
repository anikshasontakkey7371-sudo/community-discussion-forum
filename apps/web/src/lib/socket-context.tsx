'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiFetch, getStoredTokens } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/components/ui/toast';
import { NotificationItem } from '@/types';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

interface SocketContextValue {
  socket: Socket | null;
  connected: boolean;
  onlineUserIds: Set<string>;
  unreadNotifications: number;
  setUnreadNotifications: React.Dispatch<React.SetStateAction<number>>;
}

const SocketContext = createContext<SocketContextValue | undefined>(undefined);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    if (!user) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      setConnected(false);
      setUnreadNotifications(0);
      return;
    }

    // Fetch initial unread notification count & online users
    apiFetch<{ unreadCount: number }>('/notifications/unread-count')
      .then((res) => setUnreadNotifications(res.unreadCount))
      .catch(() => undefined);

    apiFetch<{ userIds: string[] }>('/chat/presence')
      .then((res) => setOnlineUserIds(new Set(res.userIds)))
      .catch(() => undefined);

    const { accessToken } = getStoredTokens();
    if (!accessToken) return;

    const instance = io(WS_URL, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });

    instance.on('connect', () => setConnected(true));
    instance.on('disconnect', () => setConnected(false));

    instance.on('presence:online', (payload: { userId: string }) => {
      setOnlineUserIds((prev) => new Set(prev).add(payload.userId));
    });

    instance.on('presence:offline', (payload: { userId: string }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(payload.userId);
        return next;
      });
    });

    instance.on('notification:new', (notif: NotificationItem) => {
      setUnreadNotifications((prev) => prev + 1);
      toast({
        title: notif.title,
        description: notif.body,
      });
    });

    setSocket(instance);

    return () => {
      instance.disconnect();
      setConnected(false);
    };
  }, [user, toast]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        onlineUserIds,
        unreadNotifications,
        setUnreadNotifications,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
