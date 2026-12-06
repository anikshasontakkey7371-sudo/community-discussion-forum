'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  FileText,
  Hash,
  ImagePlus,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Plus,
  Send,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, uploadAttachment } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useSocket } from '@/lib/socket-context';
import { cn, formatRelativeTime } from '@/lib/utils';
import { Attachment, ChatMessage, ChatRoom, PaginatedResponse, User } from '@/types';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';

function ChatContent() {
  const { user, loading: authLoading } = useAuth();
  const { socket, onlineUserIds } = useSocket();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const requestedRoomId = searchParams.get('room');

  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [messageInput, setMessageInput] = useState('');
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);

  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelDesc, setNewChannelDesc] = useState('');

  const [dmModalOpen, setDmModalOpen] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<User[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<User | null>(null);

  const activeRoom = rooms.find((r) => r.id === activeRoomId) || null;

  const loadRooms = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<ChatRoom[]>('/chat/rooms');
      setRooms(data);
      setActiveRoomId((prev) => {
        if (requestedRoomId && data.some((r) => r.id === requestedRoomId)) return requestedRoomId;
        if (prev && data.some((r) => r.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch {
      setRooms([]);
    } finally {
      setLoadingRooms(false);
    }
  }, [user, requestedRoomId]);

  useEffect(() => {
    if (user) loadRooms();
    else setLoadingRooms(false);
  }, [user, loadRooms]);

  const loadMessages = useCallback(
    async (roomId: string) => {
      setLoadingMessages(true);
      try {
        const res = await apiFetch<PaginatedResponse<ChatMessage>>(
          `/chat/rooms/${roomId}/messages?limit=60`,
        );
        setMessages(res.items);
        await apiFetch(`/chat/rooms/${roomId}/read`, { method: 'PATCH' }).catch(() => undefined);
        setRooms((prev) =>
          prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)),
        );
      } catch {
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!activeRoomId || !user) return;
    loadMessages(activeRoomId);
    socket?.emit('room:join', { roomId: activeRoomId });
  }, [activeRoomId, user, loadMessages, socket]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!socket) return;

    const onNewMessage = (msg: ChatMessage) => {
      setRooms((prev) =>
        prev.map((r) => {
          if (r.id !== msg.roomId) return r;
          const isCurrent = msg.roomId === activeRoomId;
          return {
            ...r,
            lastMessage: msg,
            unreadCount: isCurrent || msg.senderId === user?.id ? 0 : r.unreadCount + 1,
          };
        }),
      );

      if (msg.roomId === activeRoomId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.senderId !== user?.id) {
          apiFetch(`/chat/rooms/${msg.roomId}/read`, { method: 'PATCH' }).catch(() => undefined);
        }
      }
    };

    const onTypingStart = (payload: { roomId: string; userId: string; username: string }) => {
      if (payload.roomId !== activeRoomId || payload.userId === user?.id) return;
      setTypingUsers((prev) => ({ ...prev, [payload.userId]: payload.username }));
    };

    const onTypingStop = (payload: { roomId: string; userId: string }) => {
      if (payload.roomId !== activeRoomId) return;
      setTypingUsers((prev) => {
        const next = { ...prev };
        delete next[payload.userId];
        return next;
      });
    };

    socket.on('message:new', onNewMessage);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
    };
  }, [socket, activeRoomId, user?.id]);

  const handleInputChange = (val: string) => {
    setMessageInput(val);
    if (!socket || !activeRoomId) return;

    socket.emit('typing:start', { roomId: activeRoomId });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { roomId: activeRoomId });
    }, 1500);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadAttachment(file);
      setPendingAttachments((prev) => [...prev, uploaded]);
    } catch (err) {
      toast({ title: (err as Error).message || 'Upload failed', variant: 'error' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomId || (!messageInput.trim() && pendingAttachments.length === 0)) return;
    setSending(true);
    const content = messageInput.trim();
    const attachments = pendingAttachments;

    setMessageInput('');
    setPendingAttachments([]);
    socket?.emit('typing:stop', { roomId: activeRoomId });

    try {
      if (socket?.connected) {
        socket.emit('message:send', { roomId: activeRoomId, content, attachments });
      } else {
        const msg = await apiFetch<ChatMessage>(`/chat/rooms/${activeRoomId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ content, attachments }),
        });
        setMessages((prev) => [...prev, msg]);
      }
    } catch (err) {
      toast({ title: (err as Error).message || 'Failed to send message', variant: 'error' });
    } finally {
      setSending(false);
    }
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    try {
      const created = await apiFetch<ChatRoom>('/chat/rooms', {
        method: 'POST',
        body: JSON.stringify({ name: newChannelName, description: newChannelDesc }),
      });
      setNewChannelName('');
      setNewChannelDesc('');
      setCreateChannelOpen(false);
      await loadRooms();
      setActiveRoomId(created.id);
      toast({ title: `Channel #${created.name} created`, variant: 'success' });
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not create channel', variant: 'error' });
    }
  };

  const openDmDialog = async () => {
    setDmModalOpen(true);
    try {
      const res = await apiFetch<PaginatedResponse<User>>('/users?limit=30');
      setDirectoryUsers(res.items.filter((u) => u.id !== user?.id));
    } catch {
      setDirectoryUsers([]);
    }
  };

  const startDirectMessage = async (targetUserId: string) => {
    try {
      const room = await apiFetch<ChatRoom>('/chat/rooms/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      setDmModalOpen(false);
      await loadRooms();
      setActiveRoomId(room.id);
    } catch (err) {
      toast({ title: (err as Error).message || 'Could not open DM', variant: 'error' });
    }
  };

  const handleLeaveChannel = async () => {
    if (!activeRoom || activeRoom.type === 'DIRECT') return;
    await apiFetch(`/chat/rooms/${activeRoom.id}/leave`, { method: 'POST' });
    toast({ title: `Left #${activeRoom.name}` });
    await loadRooms();
  };

  if (authLoading || loadingRooms) {
    return <div className="container mx-auto py-8 text-sm">Loading real-time chat...</div>;
  }

  if (!user) {
    return (
      <div className="container mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-3">
          <h1 className="text-lg font-semibold">Sign in to join Real-Time Chat</h1>
          <p className="text-sm text-muted-foreground">
            Connect with community channels and direct messages over Socket.IO.
          </p>
          <Link href="/login">
            <Button>Sign In</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const publicChannels = rooms.filter((r) => r.type !== 'DIRECT');
  const directRooms = rooms.filter((r) => r.type === 'DIRECT');
  const typingList = Object.values(typingUsers);

  return (
    <div className="h-[calc(100vh-3.5rem)] flex overflow-hidden">
      {/* Channels & DMs Sidebar */}
      <aside className="w-64 sm:w-72 border-r bg-card/40 flex flex-col shrink-0">
        <div className="p-3 border-b flex items-center justify-between">
          <h1 className="font-semibold text-sm">Channels & DMs</h1>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setCreateChannelOpen(true)}
              title="New channel"
            >
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={openDmDialog}
              title="New direct message"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-5">
          <div className="space-y-1">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Public Channels
            </p>
            {publicChannels.map((room) => (
              <button
                key={room.id}
                onClick={() => setActiveRoomId(room.id)}
                className={cn(
                  'w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors text-left',
                  activeRoomId === room.id
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <Hash className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{room.name}</span>
                </span>
                {room.unreadCount > 0 && (
                  <Badge className="h-5 px-1.5 text-[10px]">{room.unreadCount}</Badge>
                )}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Direct Messages
            </p>
            {directRooms.length === 0 ? (
              <p className="px-2 text-xs text-muted-foreground">No DMs yet</p>
            ) : (
              directRooms.map((room) => {
                const partner = room.directPartner;
                const online = partner ? onlineUserIds.has(partner.id) || partner.isOnline : false;
                return (
                  <button
                    key={room.id}
                    onClick={() => setActiveRoomId(room.id)}
                    className={cn(
                      'w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-sm transition-colors text-left',
                      activeRoomId === room.id
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <UserAvatar
                        src={partner?.avatarUrl}
                        name={room.name}
                        size="xs"
                        isOnline={online}
                      />
                      <span className="truncate">{room.name}</span>
                    </span>
                    {room.unreadCount > 0 && (
                      <Badge className="h-5 px-1.5 text-[10px]">{room.unreadCount}</Badge>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Active Chat Panel */}
      <section className="flex-1 flex flex-col min-w-0">
        {activeRoom ? (
          <>
            <div className="h-14 border-b px-4 flex items-center justify-between gap-3 bg-background/60">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-semibold">
                  {activeRoom.type === 'DIRECT' ? (
                    <UserAvatar
                      src={activeRoom.directPartner?.avatarUrl}
                      name={activeRoom.name}
                      size="xs"
                      isOnline={
                        activeRoom.directPartner
                          ? onlineUserIds.has(activeRoom.directPartner.id)
                          : false
                      }
                    />
                  ) : (
                    <Hash className="h-4 w-4 text-primary" />
                  )}
                  <span className="truncate">{activeRoom.name}</span>
                </div>
                {activeRoom.description && (
                  <p className="text-xs text-muted-foreground truncate">
                    {activeRoom.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Badge variant="outline" className="gap-1 hidden sm:inline-flex">
                  <Users className="h-3 w-3" />
                  {activeRoom.memberCount}
                </Badge>
                {activeRoom.type !== 'DIRECT' && activeRoom.isMember && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleLeaveChannel}
                    className="text-xs text-muted-foreground"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Leave</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Message History */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {loadingMessages ? (
                <p className="text-sm text-muted-foreground">Loading messages...</p>
              ) : messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-muted-foreground space-y-1">
                  <p className="font-medium text-foreground">Start the conversation</p>
                  <p className="text-xs">Send a message or attach a file below.</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const senderOnline = onlineUserIds.has(msg.senderId);
                  return (
                    <div key={msg.id} className="flex items-start gap-3 group">
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(msg.sender)}
                        className="shrink-0 mt-0.5"
                      >
                        <UserAvatar
                          src={msg.sender.avatarUrl}
                          name={msg.sender.displayName}
                          size="sm"
                          isOnline={senderOnline}
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProfile(msg.sender)}
                            className="text-sm font-semibold hover:text-primary transition-colors"
                          >
                            {msg.sender.displayName}
                          </button>
                          <span className="text-[11px] text-muted-foreground">
                            {formatRelativeTime(msg.createdAt)}
                          </span>
                        </div>
                        {msg.content && (
                          <p className="text-sm whitespace-pre-wrap break-words mt-0.5">
                            {msg.content}
                          </p>
                        )}
                        {Array.isArray(msg.attachments) && msg.attachments.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {msg.attachments.map((att, idx) =>
                              att.isImage ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  key={`${att.url}-${idx}`}
                                  src={att.url}
                                  alt={att.filename}
                                  className="max-h-56 rounded-lg border object-cover"
                                />
                              ) : (
                                <a
                                  key={`${att.url}-${idx}`}
                                  href={att.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border bg-muted/50 px-3 py-1.5 text-xs hover:border-primary"
                                >
                                  <FileText className="h-3.5 w-3.5 text-primary" />
                                  {att.filename}
                                </a>
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Typing indicator */}
            <div className="px-4 h-5 text-xs text-muted-foreground">
              {typingList.length > 0 && (
                <span className="animate-pulse">
                  {typingList.join(', ')} {typingList.length === 1 ? 'is' : 'are'} typing...
                </span>
              )}
            </div>

            {/* Message Input */}
            <form onSubmit={handleSend} className="p-3 border-t bg-background space-y-2">
              {pendingAttachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {pendingAttachments.map((att, i) => (
                    <Badge key={`${att.url}-${i}`} variant="secondary" className="gap-1">
                      <span className="truncate max-w-[140px]">{att.filename}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingAttachments((prev) => prev.filter((_, idx) => idx !== i))
                        }
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="cursor-pointer shrink-0">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border hover:bg-muted transition-colors">
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-muted-foreground" />
                    )}
                  </span>
                  <input type="file" className="hidden" onChange={handleUpload} />
                </label>

                <Input
                  value={messageInput}
                  onChange={(e) => handleInputChange(e.target.value)}
                  placeholder={`Message #${activeRoom.name}...`}
                />

                <Button
                  type="submit"
                  size="icon"
                  disabled={sending || (!messageInput.trim() && pendingAttachments.length === 0)}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
            Select a channel or direct message to start chatting.
          </div>
        )}
      </section>

      {/* Right Members Presence Panel */}
      {activeRoom && activeRoom.members && (
        <aside className="hidden xl:flex w-60 border-l bg-card/30 flex-col p-3 space-y-3 overflow-y-auto">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Members ({activeRoom.members.length})
          </p>
          <div className="space-y-1.5">
            {activeRoom.members.map((m) => {
              const online = onlineUserIds.has(m.id) || m.isOnline;
              return (
                <button
                  key={m.id}
                  onClick={() => setSelectedProfile(m)}
                  className="w-full flex items-center gap-2.5 rounded-lg p-1.5 hover:bg-muted transition-colors text-left"
                >
                  <UserAvatar src={m.avatarUrl} name={m.displayName} size="xs" isOnline={online} />
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">{m.displayName}</p>
                    <p className="text-[10px] text-muted-foreground truncate">@{m.username}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}

      {/* Create Channel Dialog */}
      <Dialog open={createChannelOpen} onOpenChange={setCreateChannelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a Public Channel</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateChannel} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="channel-name">Channel Name</Label>
              <Input
                id="channel-name"
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="e.g. backend-guild"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="channel-desc">Description</Label>
              <Input
                id="channel-desc"
                value={newChannelDesc}
                onChange={(e) => setNewChannelDesc(e.target.value)}
                placeholder="What is this channel about?"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setCreateChannelOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Channel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Start DM Dialog */}
      <Dialog open={dmModalOpen} onOpenChange={setDmModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a Direct Message</DialogTitle>
          </DialogHeader>
          <div className="max-h-72 overflow-y-auto divide-y">
            {directoryUsers.map((u) => (
              <button
                key={u.id}
                onClick={() => startDirectMessage(u.id)}
                className="w-full flex items-center justify-between py-2.5 px-2 hover:bg-muted rounded-lg transition-colors text-left"
              >
                <div className="flex items-center gap-2.5">
                  <UserAvatar
                    src={u.avatarUrl}
                    name={u.displayName}
                    size="sm"
                    isOnline={onlineUserIds.has(u.id) || u.isOnline}
                  />
                  <div>
                    <p className="text-sm font-medium">{u.displayName}</p>
                    <p className="text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                </div>
                <Badge variant="outline">Message</Badge>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* User Profile Preview Modal */}
      <Dialog open={Boolean(selectedProfile)} onOpenChange={() => setSelectedProfile(null)}>
        <DialogContent>
          {selectedProfile && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={selectedProfile.avatarUrl}
                  name={selectedProfile.displayName}
                  size="lg"
                  isOnline={onlineUserIds.has(selectedProfile.id)}
                />
                <div>
                  <h3 className="font-bold text-lg">{selectedProfile.displayName}</h3>
                  <p className="text-xs text-muted-foreground">@{selectedProfile.username}</p>
                </div>
              </div>
              {selectedProfile.bio && <p className="text-sm">{selectedProfile.bio}</p>}
              <div className="flex items-center justify-end gap-2">
                <Link href={`/u/${selectedProfile.username}`}>
                  <Button variant="outline" size="sm">
                    View Full Profile
                  </Button>
                </Link>
                {selectedProfile.id !== user.id && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const targetId = selectedProfile.id;
                      setSelectedProfile(null);
                      startDirectMessage(targetId);
                    }}
                  >
                    Send DM
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="container mx-auto py-8 text-sm">Loading chat...</div>}>
      <ChatContent />
    </Suspense>
  );
}
