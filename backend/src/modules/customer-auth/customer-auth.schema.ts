import { z } from 'zod';
import { parseLoginIdentifier } from '@/utils/login-identifier';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

const loginIdentifierInput = z.string().trim().min(1).max(254);

/** bcrypt only uses the first 72 bytes, so cap the length instead of silently truncating. */
const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z
  .object({
    identifier: loginIdentifierInput.optional(),
    email: loginIdentifierInput.optional(),
    phone: loginIdentifierInput.optional(),
    password: z.string().min(1, 'Enter your password').max(72),
  })
  .superRefine((data, ctx) => {
    const raw = data.identifier || data.email || data.phone || '';
    if (!raw) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter your email or mobile number',
        path: ['identifier'],
      });
      return;
    }
    if (!parseLoginIdentifier(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid email or 10-digit mobile number',
        path: ['identifier'],
      });
    }
  });

export const googleLoginSchema = z.object({
  credential: z.string().trim().min(10, 'Missing Google credential').max(5000),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().max(72).optional().default(''),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  });
