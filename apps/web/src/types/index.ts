export type Role = 'ADMIN' | 'MODERATOR' | 'MEMBER';
export type UserStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';

export interface User {
  id: string;
  email?: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  role: Role;
  status: UserStatus;
  reputation: number;
  onboarded?: boolean;
  isOnline?: boolean;
  lastSeenAt?: string;
  createdAt: string;
  _count?: {
    posts: number;
    comments: number;
    bookmarks?: number;
  };
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  isArchived: boolean;
  _count?: { posts: number };
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  _count?: { posts: number };
}

export interface Attachment {
  url: string;
  filename: string;
  mimeType: string;
  size?: number;
  isImage?: boolean;
}

export interface Post {
  id: string;
  title: string;
  slug: string;
  content: string;
  attachments: Attachment[];
  isPinned: boolean;
  isLocked: boolean;
  isRemoved: boolean;
  score: number;
  trendingScore: number;
  commentCount: number;
  viewCount: number;
  authorId: string;
  categoryId: string;
  author: User;
  category: Category;
  tags: Tag[];
  userVote?: number;
  isBookmarked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommentNode {
  id: string;
  content: string;
  isRemoved: boolean;
  score: number;
  authorId: string;
  postId: string;
  parentId?: string | null;
  author: User;
  userVote?: number;
  replies: CommentNode[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatRoom {
  id: string;
  name: string;
  slug?: string | null;
  description?: string | null;
  type: 'PUBLIC' | 'PRIVATE' | 'DIRECT';
  memberCount: number;
  isMember: boolean;
  unreadCount: number;
  directPartner?: User | null;
  lastMessage?: ChatMessage | null;
  members?: Array<User & { roomRole?: string; isOnline?: boolean }>;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  content: string;
  attachments: Attachment[];
  roomId: string;
  senderId: string;
  sender: User;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'REPLY' | 'MENTION' | 'DIRECT_MESSAGE' | 'SYSTEM';
  title: string;
  body: string;
  link?: string | null;
  isRead: boolean;
  actor?: User | null;
  createdAt: string;
}

export interface FlagItem {
  id: string;
  reason: 'SPAM' | 'HARASSMENT' | 'MISINFORMATION' | 'OFF_TOPIC' | 'OTHER';
  details?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  targetType: 'POST' | 'COMMENT';
  reporter: User;
  reviewedBy?: User | null;
  post?: {
    id: string;
    title: string;
    slug: string;
    content: string;
    isRemoved: boolean;
    author: User;
  } | null;
  comment?: {
    id: string;
    content: string;
    postId: string;
    isRemoved: boolean;
    author: User;
  } | null;
  resolutionNote?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}
