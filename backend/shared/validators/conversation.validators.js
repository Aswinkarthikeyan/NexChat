import { z } from 'zod';
import { sanitizePlainText } from '../utilities/sanitize.js';
import { objectIdSchema } from './user.validators.js';

export const conversationIdParamSchema = z.object({
  conversationId: objectIdSchema,
});

export const conversationMemberParamSchema = z.object({
  conversationId: objectIdSchema,
  userId: objectIdSchema,
});

export const createDirectConversationSchema = z.object({
  participantId: objectIdSchema,
});

export const createGroupConversationSchema = z.object({
  name: z
    .string()
    .transform((v) => sanitizePlainText(v, 100))
    .refine((v) => v.length >= 2, 'Group name must be at least 2 characters')
    .refine((v) => v.length <= 100, 'Group name cannot exceed 100 characters'),
  description: z
    .string()
    .optional()
    .default('')
    .transform((v) => sanitizePlainText(v, 500)),
  image: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || v.startsWith('/uploads/groups/') || /^https?:\/\//i.test(v),
      'Invalid group image URL'
    )
    .optional()
    .default(''),
  memberIds: z
    .array(objectIdSchema)
    .min(1, 'Select at least one member for the group')
    .max(100, 'Group cannot exceed 100 members'),
});

export const updateGroupConversationSchema = z
  .object({
    name: z
      .string()
      .transform((v) => sanitizePlainText(v, 100))
      .refine((v) => v.length >= 2, 'Group name must be at least 2 characters')
      .optional(),
    description: z
      .string()
      .transform((v) => sanitizePlainText(v, 500))
      .optional(),
    image: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || v.startsWith('/uploads/groups/') || /^https?:\/\//i.test(v),
        'Invalid group image URL'
      )
      .optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.description !== undefined || data.image !== undefined,
    'Provide at least one field to update'
  );

export const addGroupMembersSchema = z.object({
  memberIds: z
    .array(objectIdSchema)
    .min(1, 'Provide at least one user ID to add')
    .max(50, 'Cannot add more than 50 members at once'),
});
