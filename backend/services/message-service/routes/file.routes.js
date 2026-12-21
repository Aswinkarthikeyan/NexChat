import { Router } from 'express';
import { uploadAttachment } from '../controllers/file.controller.js';
import { requireServiceAuth } from '../../../shared/middleware/auth.js';
import { chatAttachmentUpload } from '../../../shared/middleware/upload.js';
import { uploadRateLimiter } from '../../../shared/middleware/security.js';

const router = Router();

router.post(
  '/upload',
  requireServiceAuth,
  uploadRateLimiter,
  chatAttachmentUpload.single('file'),
  uploadAttachment
);

export default router;
