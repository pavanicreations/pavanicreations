import { z } from 'zod';

const optionalText = z
  .string()
  .trim()
  .max(200)
  .optional()
  .nullable()
  .transform((v) => (v ? v : null));

const coordinate = z
  .union([z.number(), z.string().trim()])
  .optional()
  .nullable()
  .transform((v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });

export const createStoreSchema = z.object({
  name: z.string().trim().min(1, 'Store name is required').max(120),
  code: z
    .string()
    .trim()
    .min(2, 'Code must be at least 2 characters')
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, 'Code can only use letters, numbers, - and _')
    .transform((v) => v.toUpperCase()),
  /** Omit to auto-generate `Pavani-<CODE>`; pass an existing nickname to link that Shiprocket pickup. */
  shiprocketPickupLocation: z
    .string()
    .trim()
    .max(36, 'Shiprocket pickup nickname can be at most 36 characters')
    .optional()
    .transform((v) => v || undefined),
  addressLine1: z.string().trim().min(1, 'Address is required').max(250),
  addressLine2: optionalText,
  city: z.string().trim().min(1, 'City is required').max(80),
  state: z.string().trim().min(1, 'State is required').max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
  country: z.string().trim().max(60).default('India'),
  phone: optionalText,
  email: z
    .string()
    .trim()
    .email('Invalid email')
    .optional()
    .nullable()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  latitude: coordinate,
  longitude: coordinate,
  isActive: z.boolean().optional(),
});

export const updateStoreSchema = createStoreSchema.partial();

export const createManagerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z
    .string()
    .trim()
    .email('Invalid email')
    .transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(72),
});

export const updateManagerSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  password: z.string().min(1).max(72).optional(),
  isActive: z.boolean().optional(),
});

export const managerParamsSchema = z.object({
  id: z.string().uuid('Invalid store ID'),
  managerId: z.string().uuid('Invalid manager ID'),
});

export const assignOrderStoreSchema = z.object({
  storeId: z.string().uuid('Invalid store ID'),
});

export type CreateStoreInput = z.infer<typeof createStoreSchema>;
export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;

export const storeStockQuerySchema = z.object({
  storeId: z.string().uuid('Invalid store ID').optional(),
  search: z.string().optional(),
  page: z.string().optional(),
  limit: z.string().optional(),
});

export const setStoreStockSchema = z.object({
  storeId: z.string().uuid('Invalid store ID').optional(),
  productColorId: z.string().uuid('Invalid colour ID'),
  quantity: z.number().int().min(0, 'Quantity cannot be negative'),
  reason: z.string().trim().max(200).optional(),
});
