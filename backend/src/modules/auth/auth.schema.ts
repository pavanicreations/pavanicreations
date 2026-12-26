import { z } from 'zod';
import { parseLoginIdentifier } from '@/utils/login-identifier';

const loginIdentifierInput = z.string().trim().min(1).max(254);

export const loginSchema = z
  .object({
    identifier: loginIdentifierInput.optional(),
    email: loginIdentifierInput.optional(),
    phone: loginIdentifierInput.optional(),
    password: z.string().min(1, 'Password is required'),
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

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(1, 'New password is required')
      .max(72, 'New password is too long'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

export const loginChangePasswordSchema = changePasswordSchema.and(
  z.object({
    email: z.string().email('Invalid email address'),
  }),
);

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().min(1, 'Reset link is invalid'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'),
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New password and confirmation do not match',
    path: ['confirmPassword'],
  });

export const refreshTokenSchema = z.object({
  refreshToken: z.string().optional(),
});

export const paginationSchema = z.object({
  page: z.string().optional().default('1'),
  limit: z.string().optional().default('20'),
  search: z.string().optional(),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const idParamSchema = z.object({
  id: z.string().uuid('Invalid ID'),
});

export const slugParamSchema = z.object({
  slug: z.string().min(1),
});
