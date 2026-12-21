import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LogOut,
  MessageSquarePlus,
  Search,
  Settings,
  Users,
  MessageCircle,
} from 'lucide-react';
import { Logo } from '../common/Logo';
import { Avatar } from '../common/Avatar';
import { ConversationListSkeleton } from '../common/Skeletons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import {
  formatConversationTime,
  getConversationAvatar,
  getConversationTitle,
  getLastMessagePreview,
  getOtherParticipant,
} from '../../utils/format';
import type { Conversation, TypingUser } from '../../types';

interface ConversationSidebarProps {
  conversations: Conversation[];
  loading: boolean;
  activeConversationId: string | null;
  typingByConversation: Record<string, TypingUser[]>;
  onSelectConversation: (conv: Conversation) => void;
  onOpenNewChat: () => void;
  onOpenCreateGroup: () => void;
  onLogoutClick: () => void;
}

export const ConversationSidebar: React.FC<ConversationSidebarProps> = ({
  conversations,
  loading,
  activeConversationId,
  typingByConversation,
  onSelectConversation,
  onOpenNewChat,
  onOpenCreateGroup,
  onLogoutClick,
}) => {
  const { user } = useAuth();
  const { isUserOnline, status: socketStatus } = useSocket();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'direct' | 'group'>('all');

  const currentUserId = user?.id || '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (filter !== 'all' && c.type !== filter) return false;
      if (!q) return true;
      const title = getConversationTitle(c, currentUserId).toLowerCase();
      const preview = getLastMessagePreview(c).toLowerCase();
      return title.includes(q) || preview.includes(q);
    });
  }, [conversations, search, filter, currentUserId]);

  const groupCount = conversations.filter((c) => c.type === 'group').length;
  const directCount = conversations.filter((c) => c.type === 'direct').length;

  return (
    <aside className="flex flex-col h-full bg-nex-secondary border-r border-nex-border w-full lg:w-[330px] xl:w-[350px] shrink-0">
      {/* Brand header + actions */}
      <div className="px-4 pt-4 pb-3 border-b border-nex-border/80">
        <div className="flex items-center justify-between mb-4">
          <Logo />
          <div className="flex items-center gap-1">
            <button
              onClick={onOpenNewChat}
              title="New direct conversation"
              className="p-2 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
            >
              <MessageSquarePlus className="h-4.5 w-4.5" />
            </button>
            <button
              onClick={onOpenCreateGroup}
              title="Create group conversation"
              className="p-2 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
            >
              <Users className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="h-4 w-4 text-nex-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-nex-card border border-nex-border text-sm text-nex-text placeholder:text-nex-muted/70 focus:outline-none focus:border-nex-indigo focus:ring-1 focus:ring-nex-indigo/40 transition-colors"
          />
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-1.5 mt-3">
          {[
            { id: 'all', label: `All (${conversations.length})` },
            { id: 'direct', label: `Direct (${directCount})` },
            { id: 'group', label: `Groups (${groupCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as 'all' | 'direct' | 'group')}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
                filter === tab.id
                  ? 'nex-gradient text-white shadow-sm'
                  : 'text-nex-muted hover:text-nex-text bg-nex-card/70 hover:bg-nex-hover'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {loading ? (
          <ConversationListSkeleton />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center px-6 py-12">
            <div className="h-12 w-12 rounded-2xl bg-nex-card border border-nex-border flex items-center justify-center mb-3">
              <MessageCircle className="h-6 w-6 text-nex-muted" />
            </div>
            <p className="text-sm font-medium text-nex-text">
              {search ? 'No matching conversations' : 'No conversations yet'}
            </p>
            <p className="text-xs text-nex-muted mt-1 leading-relaxed">
              {search
                ? 'Try clearing your search or switching filters.'
                : 'Start a direct chat or create a group to begin messaging.'}
            </p>
            {!search && (
              <div className="flex items-center gap-2 mt-4">
                <button
                  onClick={onOpenNewChat}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white nex-gradient hover:opacity-95"
                >
                  New Chat
                </button>
                <button
                  onClick={onOpenCreateGroup}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-nex-text bg-nex-card border border-nex-border hover:bg-nex-hover"
                >
                  New Group
                </button>
              </div>
            )}
          </div>
        ) : (
          filtered.map((conv) => {
            const isActive = conv.id === activeConversationId;
            const title = getConversationTitle(conv, currentUserId);
            const avatar = getConversationAvatar(conv, currentUserId);
            const other = getOtherParticipant(conv, currentUserId);
            const online =
              conv.type === 'direct' && other
                ? isUserOnline(other.id) || Boolean(other.isOnline)
                : false;
            const typers = (typingByConversation[conv.id] || []).filter(
              (t) => t.userId !== currentUserId
            );
            const previewText =
              typers.length > 0
                ? typers.length === 1
                  ? `${typers[0].userName} is typing...`
                  : `${typers.length} people typing...`
                : getLastMessagePreview(conv);
            const timestamp = formatConversationTime(conv.lastMessage?.createdAt || conv.lastMessageAt);

            return (
              <button
                key={conv.id}
                onClick={() => onSelectConversation(conv)}
                className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-all ${
                  isActive
                    ? 'bg-nex-indigo/15 border border-nex-indigo/35 shadow-sm'
                    : 'hover:bg-nex-hover/80 border border-transparent'
                }`}
              >
                <Avatar
                  name={title}
                  src={avatar}
                  size="md"
                  isGroup={conv.type === 'group'}
                  showStatus={conv.type === 'direct'}
                  online={online}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-nex-text truncate flex items-center gap-1.5">
                      {title}
                      {conv.type === 'group' && (
                        <Users className="h-3 w-3 text-nex-violet shrink-0" />
                      )}
                    </span>
                    <span className="text-[11px] text-nex-muted shrink-0">{timestamp}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span
                      className={`text-xs truncate ${
                        typers.length > 0
                          ? 'text-nex-online font-medium'
                          : conv.unreadCount > 0
                          ? 'text-nex-text font-medium'
                          : 'text-nex-muted'
                      }`}
                    >
                      {previewText}
                    </span>
                    {conv.unreadCount > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full nex-gradient text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Logged-in user footer */}
      <div className="p-3 border-t border-nex-border bg-nex-bg/60 flex items-center gap-2.5">
        <Link
          to="/profile"
          className="flex items-center gap-2.5 flex-1 min-w-0 p-1.5 rounded-xl hover:bg-nex-hover transition-colors"
          title="View profile"
        >
          <Avatar
            name={user?.name || 'User'}
            src={user?.profileImage}
            size="sm"
            showStatus
            online={socketStatus === 'connected'}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-nex-text truncate">{user?.name}</p>
            <p className="text-[11px] text-nex-muted truncate flex items-center gap-1">
              <span
                className={`inline-block h-1.5 w-1.5 rounded-full ${
                  socketStatus === 'connected' ? 'bg-nex-online' : 'bg-nex-warning'
                }`}
              />
              {socketStatus === 'connected' ? 'Online' : 'Reconnecting...'}
            </p>
          </div>
        </Link>

        <Link
          to="/settings"
          title="Settings"
          className="p-2 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
        >
          <Settings className="h-4 w-4" />
        </Link>
        <button
          onClick={onLogoutClick}
          title="Log out"
          className="p-2 rounded-xl text-nex-muted hover:text-nex-error hover:bg-nex-error/10 transition-colors"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
};
