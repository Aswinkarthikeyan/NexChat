export interface User {
  id: string;
  _id: string;
  name: string;
  email: string;
  profileImage: string;
  bio: string;
  isOnline?: boolean;
  lastSeen?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ReceiptEntry {
  userId: string;
  at: string;
}

export interface Attachment {
  url: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  category: 'image' | 'file';
}

export type MessageType = 'text' | 'image' | 'file';

export interface Message {
  id: string;
  _id: string;
  conversationId: string;
  senderId: string;
  clientMessageId: string;
  messageType: MessageType;
  content: string;
  attachment: Attachment | null;
  deliveredTo: ReceiptEntry[];
  readBy: ReceiptEntry[];
  createdAt: string;
  updatedAt?: string;
  // Client-only optimistic state
  status?: 'sending' | 'sent' | 'failed';
}

export type ConversationType = 'direct' | 'group';

export interface Conversation {
  id: string;
  _id: string;
  type: ConversationType;
  name: string;
  description: string;
  image: string;
  participants: User[];
  admins: string[];
  createdBy: string;
  lastMessage: {
    id: string;
    _id: string;
    conversationId: string;
    senderId: string;
    messageType: MessageType;
    content: string;
    attachment: Attachment | null;
    deliveredTo: ReceiptEntry[];
    readBy: ReceiptEntry[];
    createdAt: string;
  } | null;
  lastMessageAt: string;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SharedMediaItem extends Attachment {
  messageId: string;
  senderId: string;
  createdAt: string;
}

export interface PaginationMeta {
  limit: number;
  hasMore: boolean;
  nextCursor?: string | null;
  page?: number;
  total?: number;
  totalPages?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
  pagination?: PaginationMeta;
  errors?: Array<{ field: string; message: string }>;
}

export interface TypingUser {
  userId: string;
  userName: string;
}
