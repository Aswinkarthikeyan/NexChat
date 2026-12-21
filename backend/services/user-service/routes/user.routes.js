import { Router } from 'express';
import { createUserController } from '../controllers/user.controller.js';
import { requireServiceAuth, requireInternalSecret } from '../../../shared/middleware/auth.js';
import { validateRequest } from '../../../shared/middleware/validate.js';
import { avatarUpload } from '../../../shared/middleware/upload.js';
import { uploadRateLimiter } from '../../../shared/middleware/security.js';
import {
  internalBatchUsersSchema,
  searchUsersQuerySchema,
  updateProfileSchema,
  userIdParamSchema,
} from '../../../shared/validators/user.validators.js';

export const createUserRoutes = (redisContext) => {
  const controller = createUserController(redisContext);
  const router = Router();

  const optionalAvatarUpload = (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      return avatarUpload.single('profileImage')(req, res, next);
    }
    return next();
  };

  router.get('/', requireServiceAuth, validateRequest({ query: searchUsersQuerySchema }), controller.listUsers);
  router.get('/search', requireServiceAuth, validateRequest({ query: searchUsersQuerySchema }), controller.searchUsers);
  router.put(
    '/profile',
    requireServiceAuth,
    optionalAvatarUpload,
    validateRequest({ body: updateProfileSchema }),
    controller.updateProfile
  );
  router.post(
    '/avatar',
    requireServiceAuth,
    uploadRateLimiter,
    avatarUpload.single('profileImage'),
    controller.uploadAvatar
  );
  router.get('/:userId/status', requireServiceAuth, validateRequest({ params: userIdParamSchema }), controller.getUserStatus);
  router.get('/:userId', requireServiceAuth, validateRequest({ params: userIdParamSchema }), controller.getUserById);

  return router;
};

export const createInternalUserRoutes = (redisContext) => {
  const controller = createUserController(redisContext);
  const router = Router();

  router.use(requireInternalSecret);
  router.post('/batch', validateRequest({ body: internalBatchUsersSchema }), controller.internalBatchUsers);
  router.patch('/:userId/last-seen', validateRequest({ params: userIdParamSchema }), controller.internalUpdateLastSeen);

  return router;
};
