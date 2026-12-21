import React from 'react';
import { ArrowLeft, Info, Phone, Video } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import {
  formatLastSeen,
  getConversationAvatar,
  getConversationTitle,
  getOtherParticipant,
} from '../../utils/format';
import type { Conversation, TypingUser } from '../../types';

interface ChatHeaderProps {
  conversation: Conversation;
  typingUsers: TypingUser[];
  showInfoPanel: boolean;
  onToggleInfoPanel: () => void;
  onBackMobile: () => void;
}

export const ChatHeader: React.FC<ChatHeaderProps> = ({
  conversation,
  typingUsers,
  showInfoPanel,
  onToggleInfoPanel,
  onBackMobile,
}) => {
  const { user } = useAuth();
  const { isUserOnline, getLastSeen } = useSocket();
  const toast = useToast();

  const currentUserId = user?.id || '';
  const title = getConversationTitle(conversation, currentUserId);
  const avatar = getConversationAvatar(conversation, currentUserId);
  const other = getOtherParticipant(conversation, currentUserId);
  const online =
    conversation.type === 'direct' && other
      ? isUserOnline(other.id) || Boolean(other.isOnline)
      : false;
  const activeTypers = typingUsers.filter((t) => t.userId !== currentUserId);

  let statusText = '';
  let statusHighlight = false;
  if (activeTypers.length > 0) {
    statusText =
      activeTypers.length === 1
        ? `${activeTypers[0].userName} is typing...`
        : `${activeTypers.map((t) => t.userName).slice(0, 2).join(', ')} typing...`;
    statusHighlight = true;
  } else if (conversation.type === 'group') {
    const onlineCount = conversation.participants.filter((p) => isUserOnline(p.id)).length;
    statusText = `${conversation.participants.length} members · ${onlineCount} online`;
  } else if (online) {
    statusText = 'Online';
    statusHighlight = true;
  } else {
    statusText = formatLastSeen(getLastSeen(other?.id, other?.lastSeen));
  }

  return (
    <header className="h-16 px-3 sm:px-5 bg-nex-secondary/95 backdrop-blur-md border-b border-nex-border flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onBackMobile}
          className="lg:hidden p-2 -ml-1 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover"
          aria-label="Back to conversations"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <button
          onClick={onToggleInfoPanel}
          className="flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity"
        >
          <Avatar
            name={title}
            src={avatar}
            size="sm"
            isGroup={conversation.type === 'group'}
            showStatus={conversation.type === 'direct'}
            online={online}
          />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-semibold text-nex-text truncate">{title}</h2>
            <p
              className={`text-xs truncate ${
                statusHighlight ? 'text-nex-online font-medium' : 'text-nex-muted'
              }`}
            >
              {statusText}
            </p>
          </div>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={() => toast.info('Voice calls are coming soon in a future release.')}
          title="Audio call (visual placeholder)"
          className="p-2 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
        >
          <Phone className="h-4.5 w-4.5" />
        </button>
        <button
          onClick={() => toast.info('Video calls are coming soon in a future release.')}
          title="Video call (visual placeholder)"
          className="p-2 rounded-xl text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors"
        >
          <Video className="h-4.5 w-4.5" />
        </button>
        <button
          onClick={onToggleInfoPanel}
          title={showInfoPanel ? 'Hide conversation info' : 'Show conversation info'}
          className={`p-2 rounded-xl transition-colors ${
            showInfoPanel
              ? 'bg-nex-indigo/15 text-nex-indigo'
              : 'text-nex-muted hover:text-nex-text hover:bg-nex-hover'
          }`}
        >
          <Info className="h-4.5 w-4.5" />
        </button>
      </div>
    </header>
  );
};
