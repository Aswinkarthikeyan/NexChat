import { Router } from 'express';
import {
  getConversationMedia,
  getMessages,
  internalCreateMessage,
  internalMarkConversationRead,
  internalMarkDelivered,
  internalMarkRead,
  markConversationRead,
  markDelivered,
  markRead,
  sendMessage,
} from '../controllers/message.controller.js';
import { requireInternalSecret, requireServiceAuth } from '../../../shared/middleware/auth.js';
import { validateRequest } from '../../../shared/middleware/validate.js';
import { conversationIdParamSchema } from '../../../shared/validators/conversation.validators.js';
import {
  getMessagesQuerySchema,
  internalSendMessageSchema,
  messageIdParamSchema,
  sendMessageSchema,
} from '../../../shared/validators/message.validators.js';

export const messageRouter = Router();
messageRouter.use(requireServiceAuth);

messageRouter.get(
  '/:conversationId/media',
  validateRequest({ params: conversationIdParamSchema }),
  getConversationMedia
);
messageRouter.get(
  '/:conversationId',
  validateRequest({ params: conversationIdParamSchema, query: getMessagesQuerySchema }),
  getMessages
);
messageRouter.post('/', validateRequest({ body: sendMessageSchema }), sendMessage);
messageRouter.patch(
  '/:messageId/delivered',
  validateRequest({ params: messageIdParamSchema }),
  markDelivered
);
messageRouter.patch(
  '/:messageId/read',
  validateRequest({ params: messageIdParamSchema }),
  markRead
);
messageRouter.patch(
  '/conversation/:conversationId/read',
  validateRequest({ params: conversationIdParamSchema }),
  markConversationRead
);

export const internalMessageRouter = Router();
internalMessageRouter.use(requireInternalSecret);

internalMessageRouter.post(
  '/',
  validateRequest({ body: internalSendMessageSchema }),
  internalCreateMessage
);
internalMessageRouter.patch(
  '/:messageId/delivered',
  validateRequest({ params: messageIdParamSchema }),
  internalMarkDelivered
);
internalMessageRouter.patch(
  '/:messageId/read',
  validateRequest({ params: messageIdParamSchema }),
  internalMarkRead
);
internalMessageRouter.patch(
  '/conversation/:conversationId/read',
  validateRequest({ params: conversationIdParamSchema }),
  internalMarkConversationRead
);
