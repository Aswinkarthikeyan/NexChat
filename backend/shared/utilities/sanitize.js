import mongoose from 'mongoose';

export const isValidObjectId = (value) =>
  typeof value === 'string' && /^[a-fA-F0-9]{24}$/.test(value) && mongoose.Types.ObjectId.isValid(value);

/**
 * Removes dangerous control characters and trims excessive whitespace.
 * Does NOT HTML-escape plain message text because React escapes text nodes automatically
 * (prevents double-encoding artifacts like &amp; in chat bubbles).
 */
export const sanitizePlainText = (value, maxLength = 5000) => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\u0000/g, '')
    .replace(/[\u0001-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
};

/**
 * Sanitizes a user-supplied filename for safe display metadata (never used on disk).
 */
export const sanitizeOriginalFilename = (filename = 'file') => {
  const base = String(filename)
    .replace(/[/\\]/g, '_')
    .replace(/[\u0000-\u001F\u007F<>:"|?*]/g, '')
    .trim();
  return base.slice(0, 180) || 'file';
};

/**
 * Returns a strictly sanitized user payload with NO password or sensitive fields.
 */
export const sanitizeUser = (userDoc, onlineStatus = undefined) => {
  if (!userDoc) return null;
  const obj = typeof userDoc.toObject === 'function' ? userDoc.toObject() : userDoc;
  const id = String(obj._id || obj.id);

  const sanitized = {
    id,
    _id: id,
    name: obj.name,
    email: obj.email,
    profileImage: obj.profileImage || '',
    bio: obj.bio || '',
    lastSeen: obj.lastSeen || obj.updatedAt || null,
    createdAt: obj.createdAt,
    updatedAt: obj.updatedAt,
  };

  if (onlineStatus !== undefined) {
    sanitized.isOnline = Boolean(onlineStatus);
  }

  return sanitized;
};

/**
 * Recursively strips MongoDB operator keys ($..., keys with .) from request inputs.
 */
export const stripMongoOperators = (input) => {
  if (Array.isArray(input)) {
    return input.map(stripMongoOperators);
  }
  if (input && typeof input === 'object' && input.constructor === Object) {
    const clean = {};
    for (const [key, value] of Object.entries(input)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = stripMongoOperators(value);
    }
    return clean;
  }
  return input;
};

/**
 * Escapes special characters for safe MongoDB regex search.
 */
export const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
