import type { Conversation, User } from '../types';

/**
 * Backend (API gateway) origin, e.g. https://my-backend.example.com
 * Reads VITE_API_URL (preferred) or VITE_API_BASE_URL. A trailing slash or a
 * trailing "/api" is stripped, because the API client appends "/api" itself.
 * Left empty in local dev so Vite's proxy is used.
 */
const rawApiUrl =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ||
  '';

export const API_BASE_URL = rawApiUrl.trim().replace(/\/+$/, '').replace(/\/api$/i, '');

export const resolveAssetUrl = (path?: string | null): string => {
  if (!path) return '';
  if (/^https?:\/\//i.test(path) || path.startsWith('blob:') || path.startsWith('data:')) {
    return path;
  }
  return `${API_BASE_URL}${path}`;
};

export const getInitials = (name = ''): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const formatMessageTime = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const formatConversationTime = (iso?: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  const diffDays = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 7) {
    return d.toLocaleDateString([], { weekday: 'short' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};

export const formatDateSeparator = (iso: string): string => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
};

export const formatLastSeen = (iso?: string | null): string => {
  if (!iso) return 'Offline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Offline';
  const diffMs = Date.now() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Last seen just now';
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return `Last seen today at ${formatMessageTime(iso)}`;
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return `Last seen yesterday at ${formatMessageTime(iso)}`;
  }
  return `Last seen ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${formatMessageTime(iso)}`;
};

export const formatFileSize = (bytes: number): string => {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const getOtherParticipant = (conversation: Conversation, currentUserId: string): User | null => {
  if (conversation.type !== 'direct') return null;
  return conversation.participants.find((p) => p.id !== currentUserId) || null;
};

export const getConversationTitle = (conversation: Conversation, currentUserId: string): string => {
  if (conversation.type === 'group') return conversation.name || 'Unnamed Group';
  const other = getOtherParticipant(conversation, currentUserId);
  return other?.name || 'Unknown User';
};

export const getConversationAvatar = (conversation: Conversation, currentUserId: string): string => {
  if (conversation.type === 'group') return resolveAssetUrl(conversation.image);
  const other = getOtherParticipant(conversation, currentUserId);
  return resolveAssetUrl(other?.profileImage);
};

export const generateClientMessageId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export const getLastMessagePreview = (conversation: Conversation): string => {
  const lm = conversation.lastMessage;
  if (!lm) return conversation.type === 'group' ? 'Group created' : 'No messages yet';
  if (lm.messageType === 'image') return lm.content ? `Photo: ${lm.content}` : 'Photo';
  if (lm.messageType === 'file') {
    return lm.attachment?.originalName ? `File: ${lm.attachment.originalName}` : 'Attachment';
  }
  return lm.content || '';
};

export const ALLOWED_UPLOAD_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.pdf,.doc,.docx,.txt,image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';

export const IMAGE_UPLOAD_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';
