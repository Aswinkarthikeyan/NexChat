import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  RotateCcw,
} from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { formatFileSize, formatMessageTime, resolveAssetUrl } from '../../utils/format';
import type { Message, User } from '../../types';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  isGroup: boolean;
  sender?: User | null;
  totalOtherParticipants: number;
  showAvatar: boolean;
  onImageClick: (url: string, title: string) => void;
  onRetry?: (message: Message) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isOwn,
  isGroup,
  sender,
  totalOtherParticipants,
  showAvatar,
  onImageClick,
  onRetry,
}) => {
  const renderReceipt = () => {
    if (!isOwn) return null;
    if (message.status === 'sending') {
      return <Clock className="h-3.5 w-3.5 text-white/60" aria-label="Sending" />;
    }
    if (message.status === 'failed') {
      return <AlertCircle className="h-3.5 w-3.5 text-red-300" aria-label="Failed to send" />;
    }

    const deliveredCount = (message.deliveredTo || []).filter((r) => r.userId !== message.senderId).length;
    const readCount = (message.readBy || []).filter((r) => r.userId !== message.senderId).length;
    const required = Math.max(1, totalOtherParticipants);

    if (readCount >= required) {
      const label = isGroup
        ? `Read by all (${readCount}/${required})`
        : 'Read';
      return (
        <span title={label} className="inline-flex items-center gap-0.5 text-sky-300">
          <CheckCheck className="h-3.5 w-3.5" />
        </span>
      );
    }

    if (deliveredCount > 0 || readCount > 0) {
      const label = isGroup
        ? `Delivered ${Math.max(deliveredCount, readCount)}/${required} · Read ${readCount}/${required}`
        : 'Delivered';
      return (
        <span title={label} className="inline-flex items-center gap-0.5 text-white/80">
          <CheckCheck className="h-3.5 w-3.5" />
          {isGroup && readCount > 0 && (
            <span className="text-[10px] leading-none text-sky-300">{readCount}</span>
          )}
        </span>
      );
    }

    return (
      <span title="Sent" className="inline-flex items-center text-white/70">
        <Check className="h-3.5 w-3.5" />
      </span>
    );
  };

  const attachmentUrl = message.attachment ? resolveAssetUrl(message.attachment.url) : '';

  return (
    <div className={`flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {!isOwn && isGroup && (
        <div className="w-7 shrink-0">
          {showAvatar && (
            <Avatar name={sender?.name || 'User'} src={sender?.profileImage} size="xs" />
          )}
        </div>
      )}

      <div className={`max-w-[78%] sm:max-w-[66%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {!isOwn && isGroup && showAvatar && sender && (
          <span className="text-[11px] font-medium text-nex-muted ml-1 mb-0.5">
            {sender.name}
          </span>
        )}

        <div
          className={`rounded-2xl px-3.5 py-2.5 shadow-sm transition-all ${
            isOwn
              ? 'nex-gradient text-white rounded-br-sm'
              : 'bg-nex-card border border-nex-border text-nex-text rounded-bl-sm'
          } ${message.status === 'failed' ? 'ring-1 ring-nex-error/70 opacity-90' : ''}`}
        >
          {/* Image attachment */}
          {message.messageType === 'image' && message.attachment && (
            <button
              type="button"
              onClick={() => onImageClick(message.attachment!.url, message.attachment!.originalName)}
              className="block rounded-xl overflow-hidden mb-1.5 group focus:outline-none"
            >
              <img
                src={attachmentUrl}
                alt={message.attachment.originalName}
                loading="lazy"
                className="max-h-72 max-w-full rounded-xl object-cover group-hover:scale-[1.01] transition-transform"
              />
            </button>
          )}

          {/* Document attachment */}
          {message.messageType === 'file' && message.attachment && (
            <a
              href={attachmentUrl}
              download={message.attachment.originalName}
              className={`flex items-center gap-3 p-2.5 rounded-xl mb-1.5 transition-colors ${
                isOwn
                  ? 'bg-white/15 hover:bg-white/20 text-white'
                  : 'bg-nex-secondary border border-nex-border hover:bg-nex-hover text-nex-text'
              }`}
            >
              <div
                className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isOwn ? 'bg-white/20' : 'bg-nex-indigo/15 text-nex-indigo'
                }`}
              >
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{message.attachment.originalName}</p>
                <p className={`text-[11px] ${isOwn ? 'text-white/75' : 'text-nex-muted'}`}>
                  {formatFileSize(message.attachment.size)}
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 opacity-80" />
            </a>
          )}

          {/* Message text */}
          {message.content && (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
              {message.content}
            </p>
          )}

          {/* Timestamp + Receipts */}
          <div
            className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
              isOwn ? 'text-white/75' : 'text-nex-muted'
            }`}
          >
            <span>{formatMessageTime(message.createdAt)}</span>
            {renderReceipt()}
          </div>
        </div>

        {message.status === 'failed' && onRetry && (
          <button
            onClick={() => onRetry(message)}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-nex-error hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Failed to send — Retry
          </button>
        )}
      </div>
    </div>
  );
};
