import { api, setAuthToken } from './api';
import type {
  ApiResponse,
  Attachment,
  Conversation,
  Message,
  SharedMediaItem,
  User,
} from '../types';

export const authService = {
  async register(formData: FormData | { name: string; email: string; password: string }) {
    const res = await api.post<ApiResponse<{ user: User; token?: string }>>('/auth/register', formData);
    if (res.data.data.token) setAuthToken(res.data.data.token);
    return res.data.data.user;
  },
  async login(payload: { email: string; password: string }) {
    const res = await api.post<ApiResponse<{ user: User; token?: string }>>('/auth/login', payload);
    if (res.data.data.token) setAuthToken(res.data.data.token);
    return res.data.data.user;
  },
  async logout() {
    try {
      await api.post('/auth/logout');
    } finally {
      setAuthToken(null);
    }
  },
  async getMe() {
    const res = await api.get<ApiResponse<{ user: User }>>('/auth/me');
    return res.data.data.user;
  },
};

export const userService = {
  async listUsers(limit = 30) {
    const res = await api.get<ApiResponse<{ users: User[] }>>('/users', { params: { limit } });
    return res.data.data.users;
  },
  async searchUsers(q: string, limit = 30) {
    const res = await api.get<ApiResponse<{ users: User[] }>>('/users/search', {
      params: { q, limit },
    });
    return res.data.data.users;
  },
  async getUserById(userId: string) {
    const res = await api.get<ApiResponse<{ user: User }>>(`/users/${userId}`);
    return res.data.data.user;
  },
  async updateProfile(payload: FormData | { name?: string; bio?: string }) {
    const res = await api.put<ApiResponse<{ user: User }>>('/users/profile', payload);
    return res.data.data.user;
  },
  async uploadAvatar(file: File) {
    const fd = new FormData();
    fd.append('profileImage', file);
    const res = await api.post<ApiResponse<{ profileImage: string; user: User }>>('/users/avatar', fd);
    return res.data.data;
  },
};

export const conversationService = {
  async getConversations() {
    const res = await api.get<ApiResponse<{ conversations: Conversation[] }>>('/conversations');
    return res.data.data.conversations;
  },
  async getConversationById(conversationId: string) {
    const res = await api.get<ApiResponse<{ conversation: Conversation }>>(
      `/conversations/${conversationId}`
    );
    return res.data.data.conversation;
  },
  async createOrGetDirect(participantId: string) {
    const res = await api.post<ApiResponse<{ conversation: Conversation; isNew: boolean }>>(
      '/conversations',
      { participantId }
    );
    return res.data.data;
  },
  async createGroup(payload: {
    name: string;
    description?: string;
    memberIds: string[];
    imageFile?: File | null;
  }) {
    if (payload.imageFile) {
      const fd = new FormData();
      fd.append('name', payload.name);
      fd.append('description', payload.description || '');
      fd.append('memberIds', JSON.stringify(payload.memberIds));
      fd.append('image', payload.imageFile);
      const res = await api.post<ApiResponse<{ conversation: Conversation }>>(
        '/conversations/group',
        fd
      );
      return res.data.data.conversation;
    }
    const res = await api.post<ApiResponse<{ conversation: Conversation }>>(
      '/conversations/group',
      {
        name: payload.name,
        description: payload.description || '',
        memberIds: payload.memberIds,
      }
    );
    return res.data.data.conversation;
  },
  async updateGroup(
    conversationId: string,
    payload: { name?: string; description?: string; imageFile?: File | null }
  ) {
    if (payload.imageFile) {
      const fd = new FormData();
      if (payload.name !== undefined) fd.append('name', payload.name);
      if (payload.description !== undefined) fd.append('description', payload.description);
      fd.append('image', payload.imageFile);
      const res = await api.put<ApiResponse<{ conversation: Conversation }>>(
        `/conversations/${conversationId}`,
        fd
      );
      return res.data.data.conversation;
    }
    const body: Record<string, string> = {};
    if (payload.name !== undefined) body.name = payload.name;
    if (payload.description !== undefined) body.description = payload.description;
    const res = await api.put<ApiResponse<{ conversation: Conversation }>>(
      `/conversations/${conversationId}`,
      body
    );
    return res.data.data.conversation;
  },
  async addMembers(conversationId: string, memberIds: string[]) {
    const res = await api.post<ApiResponse<{ conversation: Conversation }>>(
      `/conversations/${conversationId}/members`,
      { memberIds }
    );
    return res.data.data.conversation;
  },
  async removeMember(conversationId: string, userId: string) {
    const res = await api.delete<
      ApiResponse<{ conversation?: Conversation; deleted: boolean; conversationId?: string }>
    >(`/conversations/${conversationId}/members/${userId}`);
    return res.data.data;
  },
  async leaveGroup(conversationId: string) {
    const res = await api.post<
      ApiResponse<{ conversation?: Conversation; deleted: boolean; conversationId?: string }>
    >(`/conversations/${conversationId}/leave`);
    return res.data.data;
  },
};

export const messageService = {
  async getMessages(conversationId: string, before?: string | null, limit = 30) {
    const res = await api.get<ApiResponse<{ messages: Message[] }>>(
      `/messages/${conversationId}`,
      {
        params: {
          limit,
          ...(before ? { before } : {}),
        },
      }
    );
    return {
      messages: res.data.data.messages,
      hasMore: Boolean(res.data.pagination?.hasMore),
      nextCursor: res.data.pagination?.nextCursor || null,
    };
  },
  async sendMessage(payload: {
    conversationId: string;
    clientMessageId: string;
    messageType: 'text' | 'image' | 'file';
    content?: string;
    attachment?: Attachment | null;
  }) {
    const res = await api.post<ApiResponse<{ message: Message; duplicate: boolean }>>(
      '/messages',
      payload
    );
    return res.data.data;
  },
  async getSharedMedia(conversationId: string) {
    const res = await api.get<
      ApiResponse<{ images: SharedMediaItem[]; files: SharedMediaItem[] }>
    >(`/messages/${conversationId}/media`);
    return res.data.data;
  },
  async markConversationRead(conversationId: string) {
    await api.patch(`/messages/conversation/${conversationId}/read`);
  },
  async uploadFile(file: File, onProgress?: (pct: number) => void) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await api.post<ApiResponse<{ attachment: Attachment }>>('/files/upload', fd, {
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      },
    });
    return res.data.data.attachment;
  },
};

export const systemService = {
  async getHealth() {
    const res = await api.get('/health');
    return res.data;
  },
  async getOnlinePresence() {
    const res = await api.get<ApiResponse<{ onlineUserIds: string[]; redisMode: string }>>(
      '/presence/online'
    );
    return res.data.data;
  },
};
