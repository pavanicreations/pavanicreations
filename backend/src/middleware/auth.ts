import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '@/config/env';
import { ApiError } from '@/shared/api-response';
import { customerAuthService } from '@/modules/customer-auth/customer-auth.service';
import { isStoreManagerRole } from '@/shared/admin-roles';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  name?: string;
  storeId?: string | null;
}

export interface AuthenticatedRequest extends Request {
  admin?: {
    id: string;
    email: string;
    name: string;
    role: string;
    /** Set only for store managers — every query must be limited to this store. */
    storeId: string | null;
  };
}

const API_PREFIX = `/api/${env.API_VERSION}`;

/** Admin API routes a store manager may call (method + path under the API prefix). */
const STORE_MANAGER_ALLOWED_ROUTES: Array<{ methods: string[]; pattern: RegExp }> = [
  { methods: ['GET', 'POST'], pattern: /^\/auth\// },
  { methods: ['GET'], pattern: /^\/stores\/mine$/ },
  { methods: ['GET', 'PATCH'], pattern: /^\/stores\/stock$/ },
  { methods: ['GET'], pattern: /^\/orders$/ },
  { methods: ['POST'], pattern: /^\/orders\/(bulk-status|bulk-fetch)$/ },
  { methods: ['GET', 'PATCH'], pattern: /^\/orders\/[0-9a-f-]{36}$/i },
  { methods: ['PATCH'], pattern: /^\/orders\/[0-9a-f-]{36}\/status$/i },
  { methods: ['GET'], pattern: /^\/dashboard\/dispatches$/ },
  { methods: ['GET', 'POST'], pattern: /^\/dashboard\/shipping\// },
];

function apiPath(req: Request): string {
  const path = (req.originalUrl || req.url).split('?')[0] ?? '';
  const trimmed = path.startsWith(API_PREFIX) ? path.slice(API_PREFIX.length) : path;
  return trimmed.replace(/\/+$/, '') || '/';
}

function isStoreManagerRouteAllowed(req: Request): boolean {
  const path = apiPath(req);
  return STORE_MANAGER_ALLOWED_ROUTES.some(
    (route) => route.methods.includes(req.method) && route.pattern.test(path),
  );
}

/** Store the manager is limited to, or null for full-access admins. */
export function adminStoreScope(req: AuthenticatedRequest): string | null {
  return req.admin && isStoreManagerRole(req.admin.role) ? req.admin.storeId : null;
}

export interface CustomerAuthenticatedRequest extends Request {
  customer?: {
    id: string;
    name: string;
    phone: string | null;
    email: string | null;
  };
  customerSessionId?: string;
}

function readAdminAccessToken(req: Request): string | null {
  return (
    (req.cookies?.accessToken as string | undefined) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null) ||
    null
  );
}

/** Lightweight JWT check for middleware that runs before route handlers (e.g. rate limiting). */
export function hasValidAdminSession(req: Request): boolean {
  const token = readAdminAccessToken(req);
  if (!token) return false;
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    return Boolean(decoded.sub && decoded.role);
  } catch {
    return false;
  }
}

export function authenticateAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const token = readAdminAccessToken(req);

  if (!token) {
    next(new ApiError(401, 'Authentication required'));
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
    req.admin = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      name: decoded.name || '',
      storeId: decoded.storeId ?? null,
    };
  } catch {
    next(new ApiError(401, 'Invalid or expired token'));
    return;
  }

  if (isStoreManagerRole(req.admin.role)) {
    if (!req.admin.storeId) {
      next(new ApiError(403, 'This store account is not linked to a store'));
      return;
    }
    if (!isStoreManagerRouteAllowed(req)) {
      next(new ApiError(403, 'Store accounts can only manage their own orders and shipping'));
      return;
    }
  }
  next();
}

/** Blocks store managers from super-admin-only routes (e.g. store management). */
export function requireFullAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.admin || isStoreManagerRole(req.admin.role)) {
    next(new ApiError(403, 'Only the main admin can do this'));
    return;
  }
  next();
}

/** Trust JWT from authenticateAdmin — avoids a DB round-trip on every admin request. */
export function loadAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.admin?.id) {
    next(new ApiError(401, 'Authentication required'));
    return;
  }
  next();
}

/**
 * Storefront customer session (permanent cookie, multi-device).
 * Does not expire until the customer logs out on that device.
 */
export function authenticateCustomer(
  req: CustomerAuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const token =
    (req.cookies?.[customerAuthService.cookieName] as string | undefined) ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : undefined);

  void customerAuthService
    .resolveSession(token)
    .then((resolved) => {
      if (!resolved) {
        next(new ApiError(401, 'Login required'));
        return;
      }
      req.customer = resolved.customer;
      req.customerSessionId = resolved.sessionId;
      next();
    })
    .catch((error) => next(error));
}

/** Optional customer auth — attaches customer when session exists, never 401s. */
export function optionalCustomer(
  req: CustomerAuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): void {
  const token = req.cookies?.[customerAuthService.cookieName] as string | undefined;
  if (!token) {
    next();
    return;
  }

  void customerAuthService
    .resolveSession(token)
    .then((resolved) => {
      if (resolved) {
        req.customer = resolved.customer;
        req.customerSessionId = resolved.sessionId;
      }
      next();
    })
    .catch(() => next());
}
