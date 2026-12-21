import { z } from 'zod';
import { sanitizePlainText } from '../utilities/sanitize.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long')
  .max(72, 'Password cannot exceed 72 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character');

export const registerSchema = z.object({
  name: z
    .string()
    .transform((v) => sanitizePlainText(v, 80))
    .refine((v) => v.length >= 2, 'Full name must be at least 2 characters')
    .refine((v) => v.length <= 80, 'Full name cannot exceed 80 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(160, 'Email cannot exceed 160 characters'),
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(72, 'Invalid credentials'),
});
