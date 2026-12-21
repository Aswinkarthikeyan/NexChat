import { z } from 'zod';
import { objectIdSchema } from './user.validators.js';
import { sendMessageSchema } from './message.validators.js';

export const socketJoinConversationSchema = z.object({
  conversationId: objectIdSchema,
});

export const socketLeaveConversationSchema = z.object({
  conversationId: objectIdSchema,
});

export const socketSendMessageSchema = sendMessageSchema;

export const socketTypingSchema = z.object({
  conversationId: objectIdSchema,
});

export const socketMessageDeliveredSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema,
});

export const socketMessageReadSchema = z.object({
  conversationId: objectIdSchema,
  messageId: objectIdSchema.optional(),
});
