import { SOCKET_EVENTS } from '../../shared/configuration/constants.js';
import { conversationClient, messageClient } from '../../shared/utilities/httpClient.js';
import {
  socketJoinConversationSchema,
  socketLeaveConversationSchema,
  socketMessageDeliveredSchema,
  socketMessageReadSchema,
  socketSendMessageSchema,
  socketTypingSchema,
} from '../../shared/validators/socket.validators.js';
import { formatZodErrors } from '../../shared/middleware/validate.js';
import { createLogger } from '../../shared/utilities/logger.js';

const log = createLogger('socket-handlers');

const TYPING_TIMEOUT_MS = 5000;

export const userRoom = (userId) => `user:${userId}`;
export const convRoom = (conversationId) => `conversation:${conversationId}`;

const respondAck = (ack, payload) => {
  if (typeof ack === 'function') {
    ack(payload);
  }
};

const emitValidationError = (socket, event, zodError, ack) => {
  const errors = formatZodErrors(zodError);
  const message = errors[0]?.message || `Invalid payload for ${event}`;
  socket.emit(SOCKET_EVENTS.ERROR, { event, message, errors });
  respondAck(ack, { success: false, message, errors });
};

const checkConversationMembership = async (conversationId, userId) => {
  const res = await conversationClient.get(
    `/internal/conversations/${conversationId}/membership/${userId}`
  );
  return res.data?.data || { exists: false, isMember: false, participants: [] };
};

export const registerSocketHandlers = ({ io, socket, typingTracker }) => {
  const userId = socket.user.id;
  const userName = socket.user.name;

  const clearTypingForConversation = (conversationId) => {
    const key = `${conversationId}:${userId}`;
    const timer = typingTracker.get(key);
    if (timer) {
      clearTimeout(timer);
      typingTracker.delete(key);
    }
    socket.to(convRoom(conversationId)).emit(SOCKET_EVENTS.TYPING_STOP, {
      conversationId,
      userId,
      userName,
    });
  };

  // Join a conversation room (strictly authorized via Conversation Service)
  socket.on(SOCKET_EVENTS.JOIN_CONVERSATION, async (payload, ack) => {
    const parsed = socketJoinConversationSchema.safeParse(payload);
    if (!parsed.success) {
      return emitValidationError(socket, SOCKET_EVENTS.JOIN_CONVERSATION, parsed.error, ack);
    }

    const { conversationId } = parsed.data;
    try {
      const membership = await checkConversationMembership(conversationId, userId);
      if (!membership.exists) {
        return respondAck(ack, { success: false, message: 'Conversation not found.' });
      }
      if (!membership.isMember) {
        socket.emit(SOCKET_EVENTS.ERROR, {
          event: SOCKET_EVENTS.JOIN_CONVERSATION,
          message: 'Not authorized to join this conversation.',
        });
        return respondAck(ack, { success: false, message: 'Unauthorized.' });
      }

      await socket.join(convRoom(conversationId));
      return respondAck(ack, { success: true, conversationId });
    } catch (err) {
      log.error(`join_conversation failed: ${err.message}`);
      return respondAck(ack, { success: false, message: 'Unable to join conversation.' });
    }
  });

  // Leave a conversation room
  socket.on(SOCKET_EVENTS.LEAVE_CONVERSATION, async (payload, ack) => {
    const parsed = socketLeaveConversationSchema.safeParse(payload);
    if (!parsed.success) {
      return emitValidationError(socket, SOCKET_EVENTS.LEAVE_CONVERSATION, parsed.error, ack);
    }
    const { conversationId } = parsed.data;
    clearTypingForConversation(conversationId);
    await socket.leave(convRoom(conversationId));
    return respondAck(ack, { success: true, conversationId });
  });

  // Send a message in real time (validated + persisted via Message Service + broadcast)
  socket.on(SOCKET_EVENTS.SEND_MESSAGE, async (payload, ack) => {
    const parsed = socketSendMessageSchema.safeParse(payload);
    if (!parsed.success) {
      return emitValidationError(socket, SOCKET_EVENTS.SEND_MESSAGE, parsed.error, ack);
    }

    const { conversationId, clientMessageId, messageType, content, attachment } = parsed.data;
    try {
      const res = await messageClient.post('/internal/messages', {
        userId,
        conversationId,
        clientMessageId,
        messageType,
        content,
        attachment,
      });

      const { message, duplicate, participants } = res.data.data;

      // Clear sender typing indicator immediately
      clearTypingForConversation(conversationId);

      if (!duplicate) {
        // Ensure sender is in the room & broadcast to both conversation room and every participant's user room
        await socket.join(convRoom(conversationId));
        const targetEmitter = (participants || []).reduce(
          (chain, pid) => chain.to(userRoom(pid)),
          io.to(convRoom(conversationId))
        );
        targetEmitter.emit(SOCKET_EVENTS.RECEIVE_MESSAGE, { message });
      }

      return respondAck(ack, {
        success: true,
        duplicate,
        message,
      });
    } catch (err) {
      const status = err.response?.status;
      const errMsg = err.response?.data?.message || 'Failed to send message.';
      log.warn(`send_message rejected (${status || 'err'}): ${errMsg}`);
      socket.emit(SOCKET_EVENTS.ERROR, { event: SOCKET_EVENTS.SEND_MESSAGE, message: errMsg });
      return respondAck(ack, { success: false, message: errMsg });
    }
  });

  // Typing indicators (ephemeral, never persisted in MongoDB)
  socket.on(SOCKET_EVENTS.TYPING_START, async (payload) => {
    const parsed = socketTypingSchema.safeParse(payload);
    if (!parsed.success) return;

    const { conversationId } = parsed.data;
    try {
      // Only allow typing events if socket is already an authorized member in the room
      if (!socket.rooms.has(convRoom(conversationId))) {
        const membership = await checkConversationMembership(conversationId, userId);
        if (!membership.isMember) return;
        await socket.join(convRoom(conversationId));
      }

      const key = `${conversationId}:${userId}`;
      const existingTimer = typingTracker.get(key);
      if (existingTimer) clearTimeout(existingTimer);

      socket.to(convRoom(conversationId)).emit(SOCKET_EVENTS.TYPING_START, {
        conversationId,
        userId,
        userName,
      });

      // Auto-stop typing if client goes silent or disconnects
      const timer = setTimeout(() => {
        typingTracker.delete(key);
        socket.to(convRoom(conversationId)).emit(SOCKET_EVENTS.TYPING_STOP, {
          conversationId,
          userId,
          userName,
        });
      }, TYPING_TIMEOUT_MS);
      typingTracker.set(key, timer);
    } catch {
      // ignore transient typing check errors
    }
  });

  socket.on(SOCKET_EVENTS.TYPING_STOP, (payload) => {
    const parsed = socketTypingSchema.safeParse(payload);
    if (!parsed.success) return;
    clearTypingForConversation(parsed.data.conversationId);
  });

  // Delivery receipt acknowledgement
  socket.on(SOCKET_EVENTS.MESSAGE_DELIVERED, async (payload, ack) => {
    const parsed = socketMessageDeliveredSchema.safeParse(payload);
    if (!parsed.success) {
      return emitValidationError(socket, SOCKET_EVENTS.MESSAGE_DELIVERED, parsed.error, ack);
    }

    const { conversationId, messageId } = parsed.data;
    try {
      const res = await messageClient.patch(`/internal/messages/${messageId}/delivered`, {
        userId,
      });
      const { message, updated, participants } = res.data.data;

      if (updated) {
        const targetEmitter = (participants || []).reduce(
          (chain, pid) => chain.to(userRoom(pid)),
          io.to(convRoom(conversationId))
        );
        targetEmitter.emit(SOCKET_EVENTS.MESSAGE_DELIVERED, {
          conversationId,
          messageId: message.id,
          userId,
          deliveredTo: message.deliveredTo,
        });
      }

      return respondAck(ack, { success: true, message });
    } catch (err) {
      return respondAck(ack, {
        success: false,
        message: err.response?.data?.message || 'Failed to update delivery receipt.',
      });
    }
  });

  // Read receipt acknowledgement (single message OR entire conversation)
  socket.on(SOCKET_EVENTS.MESSAGE_READ, async (payload, ack) => {
    const parsed = socketMessageReadSchema.safeParse(payload);
    if (!parsed.success) {
      return emitValidationError(socket, SOCKET_EVENTS.MESSAGE_READ, parsed.error, ack);
    }

    const { conversationId, messageId } = parsed.data;
    try {
      if (messageId) {
        const res = await messageClient.patch(`/internal/messages/${messageId}/read`, { userId });
        const { message, updated, participants } = res.data.data;

        if (updated) {
          const targetEmitter = (participants || []).reduce(
            (chain, pid) => chain.to(userRoom(pid)),
            io.to(convRoom(conversationId))
          );
          targetEmitter.emit(SOCKET_EVENTS.MESSAGE_READ, {
            conversationId,
            messageIds: [message.id],
            userId,
            readBy: message.readBy,
            deliveredTo: message.deliveredTo,
          });
        }
        return respondAck(ack, { success: true, messageIds: [message.id] });
      }

      const res = await messageClient.patch(
        `/internal/messages/conversation/${conversationId}/read`,
        { userId }
      );
      const { updatedMessageIds, readAt, participants } = res.data.data;

      if (updatedMessageIds.length > 0) {
        const targetEmitter = (participants || []).reduce(
          (chain, pid) => chain.to(userRoom(pid)),
          io.to(convRoom(conversationId))
        );
        targetEmitter.emit(SOCKET_EVENTS.MESSAGE_READ, {
          conversationId,
          messageIds: updatedMessageIds,
          userId,
          readAt,
        });
      }

      return respondAck(ack, { success: true, messageIds: updatedMessageIds });
    } catch (err) {
      return respondAck(ack, {
        success: false,
        message: err.response?.data?.message || 'Failed to update read receipt.',
      });
    }
  });

  // Notify participants of conversation metadata updates (new group, member added/removed, etc.)
  socket.on('notify_conversation_updated', async (payload) => {
    const parsed = socketJoinConversationSchema.safeParse(payload);
    if (!parsed.success) return;
    const { conversationId } = parsed.data;
    try {
      const membership = await checkConversationMembership(conversationId, userId);
      if (!membership.exists || !membership.isMember) return;
      const targetEmitter = (membership.participants || []).reduce(
        (chain, pid) => chain.to(userRoom(pid)),
        io.to(convRoom(conversationId))
      );
      targetEmitter.emit(SOCKET_EVENTS.CONVERSATION_UPDATED, { conversationId });
    } catch {
      // non-fatal
    }
  });

  // Cleanup all active typing timers for this socket on disconnect
  socket.on('disconnect', () => {
    for (const [key, timer] of typingTracker.entries()) {
      if (key.endsWith(`:${userId}`)) {
        const convId = key.split(':')[0];
        clearTimeout(timer);
        typingTracker.delete(key);
        socket.to(convRoom(convId)).emit(SOCKET_EVENTS.TYPING_STOP, {
          conversationId: convId,
          userId,
          userName,
        });
      }
    }
  });
};
