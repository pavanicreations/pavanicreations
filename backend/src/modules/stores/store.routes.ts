import { Router, Response } from 'express';
import { z } from 'zod';
import { storeService } from './store.service';
import {
  assignOrderStoreSchema,
  createManagerSchema,
  createStoreSchema,
  managerParamsSchema,
  updateManagerSchema,
  updateStoreSchema,
  setStoreStockSchema,
  storeStockQuerySchema,
} from './store.schema';
import { storeStockService } from './store-stock.service';
import { ApiError } from '@/shared/api-response';
import {
  adminStoreScope,
  authenticateAdmin,
  AuthenticatedRequest,
  loadAdmin,
  requireFullAdmin,
} from '@/middleware/auth';
import { asyncHandler, validateBody, validateParams, validateQuery } from '@/middleware/validate';
import { sendSuccess } from '@/shared/api-response';
import { idParamSchema } from '@/modules/auth/auth.schema';
import { paramString } from '@/utils/params';

const router = Router();

/** Store(s) visible to the caller — a manager gets only their own store. */
router.get(
  '/mine',
  authenticateAdmin,
  loadAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const storeId = adminStoreScope(req);
    const stores = await storeService.list({ storeId, includeInactive: Boolean(storeId) });
    sendSuccess(res, stores, 'Stores fetched');
  }),
);

/** Store managers always get their own store; full admins pick one (default store if omitted). */
async function stockStoreId(req: AuthenticatedRequest, requested?: string): Promise<string> {
  const scoped = adminStoreScope(req);
  if (scoped) return scoped;
  const storeId = requested || (await storeService.getDefaultStoreId());
  if (!storeId) throw new ApiError(400, 'Create a store first');
  return storeId;
}

router.get(
  '/stock',
  authenticateAdmin,
  loadAdmin,
  validateQuery(storeStockQuerySchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const query = req.query as Record<string, string>;
    const storeId = await stockStoreId(req, query.storeId);
    const result = await storeStockService.list(storeId, query);
    sendSuccess(res, result.items, 'Store stock fetched', 200, result.meta);
  }),
);

router.patch(
  '/stock',
  authenticateAdmin,
  loadAdmin,
  validateBody(setStoreStockSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const storeId = await stockStoreId(req, req.body.storeId);
    await storeStockService.setQuantity(storeId, req.body.productColorId, req.body.quantity, req.body.reason);
    sendSuccess(res, { storeId, productColorId: req.body.productColorId, quantity: req.body.quantity }, 'Stock updated');
  }),
);

router.get(
  '/for-order/:id',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const stores = await storeService.storesWithStockForOrder(paramString(req.params.id));
    sendSuccess(res, stores, 'Stores with stock fetched');
  }),
);

router.get(
  '/',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateQuery(z.object({ includeInactive: z.enum(['true', 'false']).optional() })),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const stores = await storeService.list({ includeInactive: req.query.includeInactive === 'true' });
    sendSuccess(res, stores, 'Stores fetched');
  }),
);

router.post(
  '/',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateBody(createStoreSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const store = await storeService.create(req.body);
    sendSuccess(res, store, 'Store created', 201);
  }),
);

/** Pickup addresses already registered in Shiprocket, for linking a store. */
router.get(
  '/shiprocket-pickups',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    const pickups = await storeService.listShiprocketPickups();
    sendSuccess(res, pickups, 'Shiprocket pickup locations fetched');
  }),
);

router.post(
  '/:id/shiprocket-sync',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const store = await storeService.syncShiprocketPickup(paramString(req.params.id));
    sendSuccess(res, store, `Pickup "${store.shiprocketPickupLocation}" is registered in Shiprocket`);
  }),
);

router.post(
  '/assign-order',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateBody(assignOrderStoreSchema.extend({ orderId: z.string().uuid('Invalid order ID') })),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await storeService.assignOrder(req.body.orderId, req.body.storeId);
    sendSuccess(res, result, `Order moved to ${result.storeName}`);
  }),
);

router.get(
  '/:id',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const store = await storeService.findById(paramString(req.params.id));
    sendSuccess(res, store, 'Store fetched');
  }),
);

router.patch(
  '/:id',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  validateBody(updateStoreSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const store = await storeService.update(paramString(req.params.id), req.body);
    sendSuccess(res, store, 'Store updated');
  }),
);

router.post(
  '/:id/default',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const store = await storeService.setDefault(paramString(req.params.id));
    sendSuccess(res, store, 'Default store updated');
  }),
);

router.delete(
  '/:id',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await storeService.remove(paramString(req.params.id));
    sendSuccess(res, result, 'Store deleted');
  }),
);

router.post(
  '/:id/managers',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(idParamSchema),
  validateBody(createManagerSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const manager = await storeService.createManager(paramString(req.params.id), req.body);
    sendSuccess(res, manager, 'Store manager created', 201);
  }),
);

router.patch(
  '/:id/managers/:managerId',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(managerParamsSchema),
  validateBody(updateManagerSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const manager = await storeService.updateManager(
      paramString(req.params.id),
      paramString(req.params.managerId),
      req.body,
    );
    sendSuccess(res, manager, 'Store manager updated');
  }),
);

router.delete(
  '/:id/managers/:managerId',
  authenticateAdmin,
  loadAdmin,
  requireFullAdmin,
  validateParams(managerParamsSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const result = await storeService.removeManager(
      paramString(req.params.id),
      paramString(req.params.managerId),
    );
    sendSuccess(res, result, 'Store manager removed');
  }),
);

export default router;
