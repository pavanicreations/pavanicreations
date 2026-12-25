import { NextFunction, Response } from 'express';
import { adminStoreScope, AuthenticatedRequest } from '@/middleware/auth';
import { storeService } from './store.service';

type OrderIdSource = (req: AuthenticatedRequest) => string[];

export const orderIdFromParam =
  (param: string): OrderIdSource =>
  (req) => {
    const value = req.params[param];
    return [Array.isArray(value) ? value[0] ?? '' : value ?? ''];
  };

export const orderIdsFromBody: OrderIdSource = (req) =>
  Array.isArray(req.body?.orderIds) ? (req.body.orderIds as string[]) : [];

/** For store managers, rejects the request unless every target order belongs to their store. */
export function requireOrdersInStore(getOrderIds: OrderIdSource) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const storeId = adminStoreScope(req);
    if (!storeId) {
      next();
      return;
    }
    storeService
      .assertOrdersInStore(getOrderIds(req), storeId)
      .then(() => next())
      .catch(next);
  };
}
