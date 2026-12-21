import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { env } from '../configuration/env.js';
import {
  ALLOWED_DOC_EXTENSIONS,
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_MIME_TYPES,
  EXTENSION_TO_MIMES,
} from '../configuration/constants.js';
import { ApiError } from './errorHandler.js';

const ensureDir = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
};

// Ensure base upload subdirectories exist at load time
['images', 'files', 'avatars', 'groups'].forEach((sub) => ensureDir(path.join(env.uploadDir, sub)));

const createDiskStorage = (resolveSubdir) =>
  multer.diskStorage({
    destination: (req, file, cb) => {
      const subdir = resolveSubdir(req, file);
      const target = path.join(env.uploadDir, subdir);
      ensureDir(target);
      cb(null, target);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const safeExt = [...ALLOWED_IMAGE_EXTENSIONS, ...ALLOWED_DOC_EXTENSIONS].includes(ext) ? ext : '';
      const uniqueName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
      cb(null, uniqueName);
    },
  });

const imageFileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  const allowedMimes = EXTENSION_TO_MIMES[ext];

  if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext) || !ALLOWED_IMAGE_MIME_TYPES.includes(mime) || !allowedMimes?.includes(mime)) {
    return cb(new ApiError(400, 'Only JPEG, JPG, PNG, and WEBP image files are allowed.'));
  }
  return cb(null, true);
};

const attachmentFileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  const allowedMimes = EXTENSION_TO_MIMES[ext];

  if (
    !allowedMimes ||
    !ALLOWED_MIME_TYPES.includes(mime) ||
    !allowedMimes.includes(mime)
  ) {
    return cb(
      new ApiError(
        400,
        'Unsupported file type. Allowed: JPEG, JPG, PNG, WEBP, PDF, DOC, DOCX, TXT.'
      )
    );
  }
  return cb(null, true);
};

/**
 * Inspects file magic bytes to defeat spoofed extensions / Content-Type headers.
 */
export const verifyFileMagicBytes = (filePath, ext) => {
  const normalizedExt = ext.toLowerCase();
  const fd = fs.openSync(filePath, 'r');
  try {
    const buffer = Buffer.alloc(64);
    const bytesRead = fs.readSync(fd, buffer, 0, 64, 0);
    if (bytesRead === 0) return false;
    const head = buffer.subarray(0, bytesRead);

    // JPEG: FF D8 FF
    if (normalizedExt === '.jpg' || normalizedExt === '.jpeg') {
      return bytesRead >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (normalizedExt === '.png') {
      return (
        bytesRead >= 8 &&
        head[0] === 0x89 &&
        head[1] === 0x50 &&
        head[2] === 0x4e &&
        head[3] === 0x47 &&
        head[4] === 0x0d &&
        head[5] === 0x0a &&
        head[6] === 0x1a &&
        head[7] === 0x0a
      );
    }
    // WEBP: "RIFF"...."WEBP"
    if (normalizedExt === '.webp') {
      return (
        bytesRead >= 12 &&
        head.subarray(0, 4).toString('ascii') === 'RIFF' &&
        head.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    // PDF: "%PDF-"
    if (normalizedExt === '.pdf') {
      return bytesRead >= 5 && head.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    // DOC (OLE2 Compound File): D0 CF 11 E0 A1 B1 1A E1
    if (normalizedExt === '.doc') {
      return (
        bytesRead >= 8 &&
        head[0] === 0xd0 &&
        head[1] === 0xcf &&
        head[2] === 0x11 &&
        head[3] === 0xe0 &&
        head[4] === 0xa1 &&
        head[5] === 0xb1 &&
        head[6] === 0x1a &&
        head[7] === 0xe1
      );
    }
    // DOCX (ZIP archive): 50 4B 03 04 (or 05 06 / 07 08)
    if (normalizedExt === '.docx') {
      return (
        bytesRead >= 4 &&
        head[0] === 0x50 &&
        head[1] === 0x4b &&
        (head[2] === 0x03 || head[2] === 0x05 || head[2] === 0x07) &&
        (head[3] === 0x04 || head[3] === 0x06 || head[3] === 0x08)
      );
    }
    // TXT: reject PE/ELF/script binary headers & null bytes
    if (normalizedExt === '.txt') {
      const sample = fs.readFileSync(filePath).subarray(0, 2048);
      if (sample.includes(0x00)) return false;
      // Reject Windows MZ or Linux ELF executables renamed to .txt
      if (sample.length >= 2 && sample[0] === 0x4d && sample[1] === 0x5a) return false;
      if (sample.length >= 4 && sample[0] === 0x7f && sample.subarray(1, 4).toString('ascii') === 'ELF') {
        return false;
      }
      return true;
    }

    return false;
  } finally {
    fs.closeSync(fd);
  }
};

export const safeDeleteFile = (filePath) => {
  try {
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // ignore cleanup failures
  }
};

export const avatarUpload = multer({
  storage: createDiskStorage(() => 'avatars'),
  fileFilter: imageFileFilter,
  limits: {
    fileSize: env.maxImageSizeBytes,
    files: 1,
  },
});

export const groupImageUpload = multer({
  storage: createDiskStorage(() => 'groups'),
  fileFilter: imageFileFilter,
  limits: {
    fileSize: env.maxImageSizeBytes,
    files: 1,
  },
});

export const chatAttachmentUpload = multer({
  storage: createDiskStorage((_req, file) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    return ALLOWED_IMAGE_EXTENSIONS.includes(ext) ? 'images' : 'files';
  }),
  fileFilter: attachmentFileFilter,
  limits: {
    fileSize: env.maxFileSizeBytes,
    files: 1,
  },
});
