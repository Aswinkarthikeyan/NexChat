import { Router } from 'express';
import { register, login, logout, getMe } from '../controllers/auth.controller.js';
import { validateRequest } from '../../../shared/middleware/validate.js';
import { registerSchema, loginSchema } from '../../../shared/validators/auth.validators.js';
import { requireServiceAuth } from '../../../shared/middleware/auth.js';
import { authRateLimiter } from '../../../shared/middleware/security.js';
import { avatarUpload } from '../../../shared/middleware/upload.js';

const router = Router();

// Support optional multipart avatar upload on /register while keeping JSON working cleanly
const optionalAvatarUpload = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (contentType.includes('multipart/form-data')) {
    return avatarUpload.single('profileImage')(req, res, next);
  }
  return next();
};

router.post(
  '/register',
  authRateLimiter,
  optionalAvatarUpload,
  validateRequest({ body: registerSchema }),
  register
);

router.post(
  '/login',
  authRateLimiter,
  validateRequest({ body: loginSchema }),
  login
);

router.post('/logout', logout);

router.get('/me', requireServiceAuth, getMe);

export default router;
