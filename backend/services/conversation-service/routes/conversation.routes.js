import { Router } from 'express';
import { createConversationController } from '../controllers/conversation.controller.js';
import { requireServiceAuth, requireInternalSecret } from '../../../shared/middleware/auth.js';
import { validateRequest } from '../../../shared/middleware/validate.js';
import { groupImageUpload } from '../../../shared/middleware/upload.js';
import {
  addGroupMembersSchema,
  conversationIdParamSchema,
  conversationMemberParamSchema,
  createDirectConversationSchema,
  createGroupConversationSchema,
  updateGroupConversationSchema,
} from '../../../shared/validators/conversation.validators.js';
import { userIdParamSchema } from '../../../shared/validators/user.validators.js';

const optionalGroupImageUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    return groupImageUpload.single('image')(req, res, (err) => {
      if (err) return next(err);
      // Parse JSON-stringified memberIds sent via FormData
      if (typeof req.body?.memberIds === 'string') {
        try {
          req.body.memberIds = JSON.parse(req.body.memberIds);
        } catch {
          req.body.memberIds = req.body.memberIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        }
      }
      return next();
    });
  }
  return next();
};

export const createConversationRoutes = (redisContext) => {
  const controller = createConversationController(redisContext);
  const router = Router();

  router.use(requireServiceAuth);

  router.post('/', validateRequest({ body: createDirectConversationSchema }), controller.createOrGetDirect);
  router.get('/', controller.getUserConversations);

  router.post(
    '/group',
    optionalGroupImageUpload,
    validateRequest({ body: createGroupConversationSchema }),
    controller.createGroup
  );

  router.get('/:conversationId', validateRequest({ params: conversationIdParamSchema }), controller.getConversationById);

  router.put(
    '/:conversationId',
    validateRequest({ params: conversationIdParamSchema }),
    optionalGroupImageUpload,
    validateRequest({ body: updateGroupConversationSchema }),
    controller.updateGroup
  );

  router.post(
    '/:conversationId/members',
    validateRequest({ params: conversationIdParamSchema, body: addGroupMembersSchema }),
    controller.addGroupMembers
  );

  router.delete(
    '/:conversationId/members/:userId',
    validateRequest({ params: conversationMemberParamSchema }),
    controller.removeGroupMember
  );

  router.post(
    '/:conversationId/leave',
    validateRequest({ params: conversationIdParamSchema }),
    controller.leaveGroup
  );

  return router;
};

export const createInternalConversationRoutes = (redisContext) => {
  const controller = createConversationController(redisContext);
  const router = Router();

  router.use(requireInternalSecret);

  router.get(
    '/:conversationId/membership/:userId',
    validateRequest({ params: conversationMemberParamSchema }),
    controller.internalCheckMembership
  );

  router.get(
    '/user/:userId/ids',
    validateRequest({ params: userIdParamSchema }),
    controller.internalGetUserConversationIds
  );

  router.patch(
    '/:conversationId/last-message',
    validateRequest({ params: conversationIdParamSchema }),
    controller.internalUpdateLastMessage
  );

  return router;
};
