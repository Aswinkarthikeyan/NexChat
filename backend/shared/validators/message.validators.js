import { z } from 'zod';
import { sanitizePlainText } from '../utilities/sanitize.js';
import { ALLOWED_MIME_TYPES, PAGINATION } from '../configuration/constants.js';
import { objectIdSchema } from './user.validators.js';

export const messageIdParamSchema = z.object({
  messageId: objectIdSchema,
});

export const attachmentPayloadSchema = z.object({
  url: z
    .string()
    .trim()
    .refine(
      (v) => v.startsWith('/uploads/images/') || v.startsWith('/uploads/files/'),
      'Invalid attachment URL'
    ),
  filename: z.string().trim().min(1).max(200),
  originalName: z
    .string()
    .transform((v) => sanitizePlainText(v, 200))
    .refine((v) => v.length >= 1, 'Original filename is required'),
  mimeType: z
    .string()
    .trim()
    .refine((v) => ALLOWED_MIME_TYPES.includes(v.toLowerCase()), 'Unsupported attachment MIME type'),
  size: z.number().int().positive().max(15 * 1024 * 1024),
  category: z.enum(['image', 'file']),
});

const refineMessagePayload = (data, ctx) => {
  if (data.messageType === 'text') {
    if (!data.content || data.content.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['content'],
        message: 'Message content cannot be empty',
      });
    }
  } else if (!data.attachment) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['attachment'],
      message: 'Attachment metadata is required for image or file messages',
    });
  } else if (data.messageType !== data.attachment.category) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['messageType'],
      message: 'Message type does not match attachment category',
    });
  }
};

export const sendMessageBaseSchema = z.object({
  conversationId: objectIdSchema,
  clientMessageId: z
    .string()
    .trim()
    .min(4, 'Invalid clientMessageId')
    .max(100, 'clientMessageId too long'),
  messageType: z.enum(['text', 'image', 'file']).optional().default('text'),
  content: z
    .string()
    .optional()
    .default('')
    .transform((v) => sanitizePlainText(v, 5000)),
  attachment: attachmentPayloadSchema.nullable().optional().default(null),
});

export const sendMessageSchema = sendMessageBaseSchema.superRefine(refineMessagePayload);

export const internalSendMessageSchema = sendMessageBaseSchema
  .extend({ userId: objectIdSchema })
  .superRefine(refineMessagePayload);

export const getMessagesQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PAGINATION.MAX_MESSAGE_LIMIT)
    .optional()
    .default(PAGINATION.DEFAULT_MESSAGE_LIMIT),
  before: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || v.includes('_'), 'Invalid cursor format'),
});

export const markConversationReadSchema = z.object({
  conversationId: objectIdSchema,
});
