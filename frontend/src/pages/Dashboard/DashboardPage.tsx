import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Loader2, MessageSquareCode, Users, WifiOff } from 'lucide-react';
import { ConversationSidebar } from '../../components/sidebar/ConversationSidebar';
import { ChatHeader } from '../../components/chat/ChatHeader';
import { MessageBubble } from '../../components/chat/MessageBubble';
import { MessageComposer } from '../../components/chat/MessageComposer';
import { InfoPanel } from '../../components/chat/InfoPanel';
import { NewChatModal } from '../../components/modals/NewChatModal';
import { CreateGroupModal } from '../../components/modals/CreateGroupModal';
import { AddMembersModal } from '../../components/modals/AddMembersModal';
import { ImageLightbox } from '../../components/modals/ImageLightbox';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { MessageListSkeleton } from '../../components/common/Skeletons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { useToast } from '../../context/ToastContext';
import { conversationService, messageService } from '../../services/endpoints';
import { extractApiError } from '../../services/api';
import { formatDateSeparator, generateClientMessageId } from '../../utils/format';
import type { Conversation, Message, TypingUser, User } from '../../types';

export const DashboardPage: React.FC = () => {
  const { user, logout } = useAuth();
  const { socket, status: socketStatus } = useSocket();
  const toast = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [typingByConv, setTypingByConv] = useState<Record<string, TypingUser[]>>({});
  const [showInfoPanel, setShowInfoPanel] = useState(true);
  const [mediaRefreshTrigger, setMediaRefreshTrigger] = useState(0);

  const [showNewChat, setShowNewChat] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddMembers, setShowAddMembers] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; title: string } | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const pendingScrollAdjustRef = useRef<{ prevHeight: number; prevTop: number } | null>(null);
  const prevSocketStatusRef = useRef<string>(socketStatus);

  const currentUserId = user?.id || '';
  activeConvIdRef.current = activeConversationId;

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const participantMap = useMemo(() => {
    const map = new Map<string, User>();
    activeConversation?.participants.forEach((p) => map.set(p.id, p));
    return map;
  }, [activeConversation]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' });
  }, []);

  const fetchConversations = useCallback(async () => {
    try {
      const list = await conversationService.getConversations();
      setConversations(list);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        await logout();
        return;
      }
      toast.error(extractApiError(err, 'Failed to load conversations.'));
    } finally {
      setLoadingConversations(false);
    }
  }, [toast, logout]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  // Refetch conversations upon socket reconnection so missed events stay synced
  useEffect(() => {
    if (prevSocketStatusRef.current === 'reconnecting' && socketStatus === 'connected') {
      fetchConversations();
      if (activeConvIdRef.current) {
        socket?.emit('join_conversation', { conversationId: activeConvIdRef.current });
      }
    }
    prevSocketStatusRef.current = socketStatus;
  }, [socketStatus, fetchConversations, socket]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeConversationId) {
      setMessages([]);
      setHasMore(false);
      setNextCursor(null);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    setHasMore(false);
    setNextCursor(null);

    socket?.emit('join_conversation', { conversationId: activeConversationId });

    messageService
      .getMessages(activeConversationId, null, 30)
      .then((res) => {
        if (cancelled) return;
        setMessages(res.messages);
        setHasMore(res.hasMore);
        setNextCursor(res.nextCursor);

        // Zero unread badge locally and notify backend + senders of read receipt
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConversationId ? { ...c, unreadCount: 0 } : c))
        );

        const hasUnread = res.messages.some(
          (m) =>
            m.senderId !== currentUserId &&
            !m.readBy.some((r) => r.userId === currentUserId)
        );
        if (hasUnread) {
          if (socket?.connected) {
            socket.emit('message_read', { conversationId: activeConversationId });
          } else {
            messageService.markConversationRead(activeConversationId).catch(() => {});
          }
        }

        requestAnimationFrame(() => scrollToBottom('auto'));
      })
      .catch((err) => {
        if (!cancelled) toast.error(extractApiError(err, 'Failed to load message history.'));
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeConversationId, currentUserId, socket, scrollToBottom, toast]);

  // Preserve exact scroll position when older messages are prepended
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    const adj = pendingScrollAdjustRef.current;
    if (el && adj) {
      const diff = el.scrollHeight - adj.prevHeight;
      el.scrollTop = adj.prevTop + diff;
      pendingScrollAdjustRef.current = null;
    }
  }, [messages]);

  const loadOlderMessages = useCallback(async () => {
    if (!activeConversationId || !hasMore || !nextCursor || loadingOlder) return;
    const el = scrollContainerRef.current;
    if (el) {
      pendingScrollAdjustRef.current = {
        prevHeight: el.scrollHeight,
        prevTop: el.scrollTop,
      };
    }

    setLoadingOlder(true);
    try {
      const res = await messageService.getMessages(activeConversationId, nextCursor, 30);
      setMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        const older = res.messages.filter((m) => !seen.has(m.id));
        return [...older, ...prev];
      });
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
    } catch (err) {
      pendingScrollAdjustRef.current = null;
      toast.error(extractApiError(err, 'Failed to load older messages.'));
    } finally {
      setLoadingOlder(false);
    }
  }, [activeConversationId, hasMore, nextCursor, loadingOlder, toast]);

  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current;
    if (!el || loadingOlder || !hasMore) return;
    if (el.scrollTop < 120) {
      loadOlderMessages();
    }
  };

  // Real-time Socket.IO event subscriptions (with strict cleanup)
  useEffect(() => {
    if (!socket) return;

    const onReceiveMessage = ({ message }: { message: Message }) => {
      const isCurrentConv = activeConvIdRef.current === message.conversationId;
      const isFromOther = message.senderId !== currentUserId;

      // Update conversation preview, ordering, and unread count
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === message.conversationId);
        if (!exists) {
          fetchConversations();
          return prev;
        }
        const updated = prev.map((c) => {
          if (c.id !== message.conversationId) return c;
          return {
            ...c,
            lastMessage: {
              id: message.id,
              _id: message.id,
              conversationId: message.conversationId,
              senderId: message.senderId,
              messageType: message.messageType,
              content: message.content,
              attachment: message.attachment,
              deliveredTo: message.deliveredTo,
              readBy: message.readBy,
              createdAt: message.createdAt,
            },
            lastMessageAt: message.createdAt,
            unreadCount: !isCurrentConv && isFromOther ? c.unreadCount + 1 : 0,
          };
        });
        return [...updated].sort(
          (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
        );
      });

      if (isCurrentConv) {
        setMessages((prev) => {
          // Reconcile optimistic message by clientMessageId or ignore duplicate ID
          const byClient = prev.findIndex(
            (m) => m.clientMessageId === message.clientMessageId
          );
          if (byClient >= 0) {
            const copy = [...prev];
            copy[byClient] = { ...message, status: 'sent' };
            return copy;
          }
          if (prev.some((m) => m.id === message.id)) return prev;
          return [...prev, { ...message, status: 'sent' }];
        });

        if (message.messageType !== 'text') {
          setMediaRefreshTrigger((n) => n + 1);
        }

        requestAnimationFrame(() => scrollToBottom('smooth'));

        if (isFromOther) {
          socket.emit('message_read', {
            conversationId: message.conversationId,
            messageId: message.id,
          });
        }
      } else if (isFromOther) {
        // Acknowledge delivery even when user is viewing a different conversation
        socket.emit('message_delivered', {
          conversationId: message.conversationId,
          messageId: message.id,
        });
      }
    };

    const onTypingStart = (payload: {
      conversationId: string;
      userId: string;
      userName: string;
    }) => {
      if (payload.userId === currentUserId) return;
      setTypingByConv((prev) => {
        const list = prev[payload.conversationId] || [];
        if (list.some((t) => t.userId === payload.userId)) return prev;
        return {
          ...prev,
          [payload.conversationId]: [...list, { userId: payload.userId, userName: payload.userName }],
        };
      });
    };

    const onTypingStop = (payload: { conversationId: string; userId: string }) => {
      setTypingByConv((prev) => {
        const list = prev[payload.conversationId];
        if (!list) return prev;
        const filtered = list.filter((t) => t.userId !== payload.userId);
        return { ...prev, [payload.conversationId]: filtered };
      });
    };

    const onMessageDelivered = (payload: {
      conversationId: string;
      messageId: string;
      userId: string;
      deliveredTo?: Array<{ userId: string; at: string }>;
    }) => {
      if (activeConvIdRef.current !== payload.conversationId) return;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== payload.messageId) return m;
          if (payload.deliveredTo) return { ...m, deliveredTo: payload.deliveredTo };
          if (m.deliveredTo.some((r) => r.userId === payload.userId)) return m;
          return {
            ...m,
            deliveredTo: [...m.deliveredTo, { userId: payload.userId, at: new Date().toISOString() }],
          };
        })
      );
    };

    const onMessageRead = (payload: {
      conversationId: string;
      messageIds: string[];
      userId: string;
      readAt?: string;
    }) => {
      if (activeConvIdRef.current !== payload.conversationId) return;
      const idSet = new Set(payload.messageIds || []);
      const at = payload.readAt || new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) => {
          if (!idSet.has(m.id)) return m;
          const nextDelivered = m.deliveredTo.some((r) => r.userId === payload.userId)
            ? m.deliveredTo
            : [...m.deliveredTo, { userId: payload.userId, at }];
          const nextRead = m.readBy.some((r) => r.userId === payload.userId)
            ? m.readBy
            : [...m.readBy, { userId: payload.userId, at }];
          return { ...m, deliveredTo: nextDelivered, readBy: nextRead };
        })
      );
    };

    const onConversationUpdated = () => {
      fetchConversations();
    };

    const onSocketError = (payload: { event?: string; message?: string }) => {
      if (payload?.message) {
        toast.error(payload.message);
      }
    };

    socket.on('receive_message', onReceiveMessage);
    socket.on('typing_start', onTypingStart);
    socket.on('typing_stop', onTypingStop);
    socket.on('message_delivered', onMessageDelivered);
    socket.on('message_read', onMessageRead);
    socket.on('conversation_updated', onConversationUpdated);
    socket.on('socket_error', onSocketError);

    return () => {
      socket.off('receive_message', onReceiveMessage);
      socket.off('typing_start', onTypingStart);
      socket.off('typing_stop', onTypingStop);
      socket.off('message_delivered', onMessageDelivered);
      socket.off('message_read', onMessageRead);
      socket.off('conversation_updated', onConversationUpdated);
      socket.off('socket_error', onSocketError);
    };
  }, [socket, currentUserId, fetchConversations, scrollToBottom, toast]);

  const sendPayload = useCallback(
    async (convId: string, optimisticMsg: Message) => {
      const wirePayload = {
        conversationId: convId,
        clientMessageId: optimisticMsg.clientMessageId,
        messageType: optimisticMsg.messageType,
        content: optimisticMsg.content,
        attachment: optimisticMsg.attachment,
      };

      try {
        if (socket?.connected) {
          await new Promise<void>((resolve, reject) => {
            socket.emit(
              'send_message',
              wirePayload,
              (ack?: { success: boolean; message?: Message | string }) => {
                if (ack?.success && ack.message && typeof ack.message !== 'string') {
                  const confirmed = ack.message;
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.clientMessageId === optimisticMsg.clientMessageId
                        ? { ...confirmed, status: 'sent' }
                        : m
                    )
                  );
                  if (confirmed.messageType !== 'text') {
                    setMediaRefreshTrigger((n) => n + 1);
                  }
                  resolve();
                } else {
                  reject(new Error(typeof ack?.message === 'string' ? ack.message : 'Failed to send message.'));
                }
              }
            );
          });
        } else {
          // Graceful REST fallback if socket is temporarily reconnecting
          const { message: confirmed } = await messageService.sendMessage(wirePayload);
          setMessages((prev) =>
            prev.map((m) =>
              m.clientMessageId === optimisticMsg.clientMessageId
                ? { ...confirmed, status: 'sent' }
                : m
            )
          );
          if (confirmed.messageType !== 'text') setMediaRefreshTrigger((n) => n + 1);
          fetchConversations();
        }
      } catch (err) {
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === optimisticMsg.clientMessageId
              ? { ...m, status: 'failed' }
              : m
          )
        );
        toast.error(extractApiError(err, 'Message failed to send.'));
      }
    },
    [socket, fetchConversations, toast]
  );

  const handleSendMessage = async ({ text, file }: { text: string; file?: File | null }) => {
    if (!activeConversationId) return;
    let attachment = null;
    let messageType: 'text' | 'image' | 'file' = 'text';

    if (file) {
      try {
        attachment = await messageService.uploadFile(file);
        messageType = attachment.category;
      } catch (err) {
        toast.error(extractApiError(err, 'File upload failed.'));
        return;
      }
    }

    const clientMessageId = generateClientMessageId();
    const optimisticMsg: Message = {
      id: `temp-${clientMessageId}`,
      _id: `temp-${clientMessageId}`,
      conversationId: activeConversationId,
      senderId: currentUserId,
      clientMessageId,
      messageType,
      content: text,
      attachment,
      deliveredTo: [],
      readBy: [],
      createdAt: new Date().toISOString(),
      status: 'sending',
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    requestAnimationFrame(() => scrollToBottom('smooth'));
    await sendPayload(activeConversationId, optimisticMsg);
  };

  const handleRetryMessage = async (failedMsg: Message) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.clientMessageId === failedMsg.clientMessageId ? { ...m, status: 'sending' } : m
      )
    );
    await sendPayload(failedMsg.conversationId, failedMsg);
  };

  const handleStartDirectChat = async (targetUser: User) => {
    try {
      const { conversation } = await conversationService.createOrGetDirect(targetUser.id);
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== conversation.id);
        return [conversation, ...filtered];
      });
      setActiveConversationId(conversation.id);
      socket?.emit('join_conversation', { conversationId: conversation.id });
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to start conversation.'));
    }
  };

  const handleGroupCreated = (conv: Conversation) => {
    setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
    setActiveConversationId(conv.id);
    socket?.emit('join_conversation', { conversationId: conv.id });
    socket?.emit('notify_conversation_updated', { conversationId: conv.id });
  };

  const handleConversationUpdated = (updated: Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    socket?.emit('notify_conversation_updated', { conversationId: updated.id });
  };

  const handleConversationRemoved = (convId: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConversationId === convId) setActiveConversationId(null);
    socket?.emit('leave_conversation', { conversationId: convId });
  };

  const activeTypers = activeConversationId
    ? (typingByConv[activeConversationId] || []).filter((t) => t.userId !== currentUserId)
    : [];

  return (
    <div className="h-screen w-screen overflow-hidden bg-nex-bg flex flex-col">
      {/* Reconnection Banner */}
      {socketStatus === 'reconnecting' && (
        <div className="bg-nex-warning/15 border-b border-nex-warning/30 px-4 py-1.5 flex items-center justify-center gap-2 text-xs font-medium text-nex-warning shrink-0">
          <WifiOff className="h-3.5 w-3.5" />
          Connection lost — reconnecting to NEXCHAT real-time server...
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Sidebar (hidden on mobile when a conversation is open) */}
        <div
          className={`${
            activeConversationId ? 'hidden lg:flex' : 'flex'
          } w-full lg:w-auto h-full shrink-0`}
        >
          <ConversationSidebar
            conversations={conversations}
            loading={loadingConversations}
            activeConversationId={activeConversationId}
            typingByConversation={typingByConv}
            onSelectConversation={(conv) => setActiveConversationId(conv.id)}
            onOpenNewChat={() => setShowNewChat(true)}
            onOpenCreateGroup={() => setShowCreateGroup(true)}
            onLogoutClick={() => setConfirmLogout(true)}
          />
        </div>

        {/* Center Main Chat Area */}
        <main
          className={`${
            activeConversationId ? 'flex' : 'hidden lg:flex'
          } flex-1 flex-col min-w-0 h-full bg-nex-bg relative`}
        >
          {activeConversation ? (
            <>
              <ChatHeader
                conversation={activeConversation}
                typingUsers={activeTypers}
                showInfoPanel={showInfoPanel}
                onToggleInfoPanel={() => setShowInfoPanel((prev) => !prev)}
                onBackMobile={() => setActiveConversationId(null)}
              />

              {/* Message Feed */}
              <div
                ref={scrollContainerRef}
                onScroll={handleMessagesScroll}
                className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-2.5"
              >
                {loadingMessages ? (
                  <MessageListSkeleton />
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6">
                    <div className="h-16 w-16 rounded-2xl bg-nex-card border border-nex-border flex items-center justify-center mb-4">
                      {activeConversation.type === 'group' ? (
                        <Users className="h-8 w-8 text-nex-violet" />
                      ) : (
                        <MessageSquareCode className="h-8 w-8 text-nex-indigo" />
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-nex-text">
                      Start the conversation
                    </h3>
                    <p className="text-sm text-nex-muted mt-1 max-w-xs leading-relaxed">
                      Send a message, image, or document to kick things off. Everything syncs in
                      real time.
                    </p>
                  </div>
                ) : (
                  <>
                    {hasMore && (
                      <div className="flex justify-center py-2">
                        <button
                          onClick={loadOlderMessages}
                          disabled={loadingOlder}
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-nex-card border border-nex-border text-nex-muted hover:text-nex-text hover:bg-nex-hover transition-colors disabled:opacity-60"
                        >
                          {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {loadingOlder ? 'Loading earlier messages...' : 'Load older messages'}
                        </button>
                      </div>
                    )}

                    {messages.map((msg, idx) => {
                      const prevMsg = messages[idx - 1];
                      const currentDateKey = new Date(msg.createdAt).toDateString();
                      const prevDateKey = prevMsg
                        ? new Date(prevMsg.createdAt).toDateString()
                        : null;
                      const showDateSeparator = currentDateKey !== prevDateKey;
                      const isOwn = msg.senderId === currentUserId;
                      const showAvatar =
                        !isOwn && (!prevMsg || prevMsg.senderId !== msg.senderId || showDateSeparator);

                      return (
                        <React.Fragment key={msg.clientMessageId || msg.id}>
                          {showDateSeparator && (
                            <div className="flex items-center justify-center my-4">
                              <span className="px-3 py-1 rounded-full bg-nex-card/90 border border-nex-border text-[11px] font-medium text-nex-muted">
                                {formatDateSeparator(msg.createdAt)}
                              </span>
                            </div>
                          )}
                          <MessageBubble
                            message={msg}
                            isOwn={isOwn}
                            isGroup={activeConversation.type === 'group'}
                            sender={participantMap.get(msg.senderId)}
                            totalOtherParticipants={Math.max(
                              1,
                              activeConversation.participants.length - 1
                            )}
                            showAvatar={showAvatar}
                            onImageClick={(src, title) => setLightbox({ src, title })}
                            onRetry={handleRetryMessage}
                          />
                        </React.Fragment>
                      );
                    })}

                    {/* Typing indicator pill */}
                    {activeTypers.length > 0 && (
                      <div className="flex items-center gap-2 pt-1">
                        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl rounded-bl-sm bg-nex-card border border-nex-border text-xs text-nex-muted">
                          <span className="flex items-center gap-1">
                            <span className="h-1.5 w-1.5 rounded-full bg-nex-indigo typing-dot-1" />
                            <span className="h-1.5 w-1.5 rounded-full bg-nex-indigo typing-dot-2" />
                            <span className="h-1.5 w-1.5 rounded-full bg-nex-indigo typing-dot-3" />
                          </span>
                          <span>
                            {activeTypers.length === 1
                              ? `${activeTypers[0].userName} is typing...`
                              : `${activeTypers.map((t) => t.userName).join(', ')} are typing...`}
                          </span>
                        </div>
                      </div>
                    )}
                    <div ref={bottomAnchorRef} />
                  </>
                )}
              </div>

              <MessageComposer
                onSendMessage={handleSendMessage}
                onTypingStart={() =>
                  socket?.emit('typing_start', { conversationId: activeConversation.id })
                }
                onTypingStop={() =>
                  socket?.emit('typing_stop', { conversationId: activeConversation.id })
                }
              />
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 relative overflow-hidden">
              <div className="absolute h-72 w-72 rounded-full bg-nex-indigo/10 blur-3xl pointer-events-none" />
              <div className="relative z-10 max-w-md flex flex-col items-center">
                <div className="h-16 w-16 rounded-2xl nex-gradient flex items-center justify-center shadow-glow mb-5">
                  <MessageSquareCode className="h-8 w-8 text-white" />
                </div>
                <h2 className="text-2xl font-bold text-nex-text">
                  Welcome to NEX<span className="nex-gradient-text">CHAT</span>
                </h2>
                <p className="text-sm text-nex-muted mt-2 leading-relaxed">
                  Select a conversation from the sidebar, search for colleagues, or create a group
                  channel to collaborate in real time.
                </p>
                <div className="flex items-center gap-3 mt-6">
                  <button
                    onClick={() => setShowNewChat(true)}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white nex-gradient shadow-glow hover:opacity-95 transition-opacity"
                  >
                    Start a Chat
                  </button>
                  <button
                    onClick={() => setShowCreateGroup(true)}
                    className="px-5 py-2.5 rounded-xl text-sm font-medium text-nex-text bg-nex-card border border-nex-border hover:bg-nex-hover transition-colors"
                  >
                    Create Group
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Right Information Panel (collapsible) */}
        {activeConversation && showInfoPanel && (
          <div className="hidden xl:flex h-full shrink-0">
            <InfoPanel
              conversation={activeConversation}
              mediaRefreshTrigger={mediaRefreshTrigger}
              onClose={() => setShowInfoPanel(false)}
              onOpenAddMembers={() => setShowAddMembers(true)}
              onImageClick={(src, title) => setLightbox({ src, title })}
              onConversationUpdated={handleConversationUpdated}
              onConversationRemoved={handleConversationRemoved}
            />
          </div>
        )}

        {/* Info Panel Drawer overlay on smaller screens */}
        {activeConversation && showInfoPanel && (
          <div className="xl:hidden fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm">
            <div className="w-full max-w-xs h-full">
              <InfoPanel
                conversation={activeConversation}
                mediaRefreshTrigger={mediaRefreshTrigger}
                onClose={() => setShowInfoPanel(false)}
                onOpenAddMembers={() => setShowAddMembers(true)}
                onImageClick={(src, title) => setLightbox({ src, title })}
                onConversationUpdated={handleConversationUpdated}
                onConversationRemoved={handleConversationRemoved}
              />
            </div>
          </div>
        )}
      </div>

      {/* Modals & Dialogs */}
      <NewChatModal
        open={showNewChat}
        onClose={() => setShowNewChat(false)}
        onSelectUser={handleStartDirectChat}
      />

      <CreateGroupModal
        open={showCreateGroup}
        onClose={() => setShowCreateGroup(false)}
        onCreated={handleGroupCreated}
      />

      {activeConversation && activeConversation.type === 'group' && (
        <AddMembersModal
          open={showAddMembers}
          conversation={activeConversation}
          onClose={() => setShowAddMembers(false)}
          onUpdated={handleConversationUpdated}
        />
      )}

      <ImageLightbox
        src={lightbox?.src || null}
        title={lightbox?.title}
        onClose={() => setLightbox(null)}
      />

      <ConfirmDialog
        open={confirmLogout}
        title="Log out of NEXCHAT?"
        description="You will be disconnected from real-time updates and returned to the login screen."
        confirmLabel="Log Out"
        onConfirm={async () => {
          setConfirmLogout(false);
          await logout();
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  );
};
