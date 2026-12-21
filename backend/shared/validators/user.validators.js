import { z } from 'zod';
import { sanitizePlainText } from '../utilities/sanitize.js';
import { PAGINATION } from '../configuration/constants.js';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid identifier format');

export const userIdParamSchema = z.object({
  userId: objectIdSchema,
});

export const updateProfileSchema = z.object({
  name: z
    .string()
    .transform((v) => sanitizePlainText(v, 80))
    .refine((v) => v.length >= 2, 'Full name must be at least 2 characters')
    .optional(),
  bio: z
    .string()
    .transform((v) => sanitizePlainText(v, 240))
    .optional(),
  profileImage: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || v.startsWith('/uploads/avatars/') || /^https?:\/\//i.test(v),
      'Invalid profile image URL'
    )
    .optional(),
});

export const searchUsersQuerySchema = z.object({
  q: z
    .string()
    .optional()
    .default('')
    .transform((v) => sanitizePlainText(v, 100)),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.MAX_USER_LIMIT)
    .optional()
    .default(PAGINATION.DEFAULT_USER_LIMIT),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
});

export const internalBatchUsersSchema = z.object({
  userIds: z.array(objectIdSchema).max(200),
});
