import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { customerAuthService } from './customer-auth.service';
import {
  registerSchema,
  loginSchema,
  googleLoginSchema,
  changePasswordSchema,
} from './customer-auth.schema';
import { validateBody, asyncHandler } from '@/middleware/validate';
import {
  authenticateCustomer,
  CustomerAuthenticatedRequest,
} from '@/middleware/auth';
import { sendSuccess } from '@/shared/api-response';

const router = Router();

/** Slow down password guessing / signup abuse per IP. */
const credentialLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many attempts. Please wait a few minutes and try again.',
    });
  },
});

function sessionMeta(req: Request) {
  return {
    userAgent: req.get('user-agent') || undefined,
    ipAddress: req.ip,
  };
}

router.post(
  '/register',
  credentialLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res: Response) => {
    const result = await customerAuthService.register(req.body, sessionMeta(req));
    customerAuthService.setSessionCookie(res, result.rawToken);
    sendSuccess(res, { customer: result.customer }, 'Account created', 201);
  }),
);

router.post(
  '/login',
  credentialLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res: Response) => {
    const identifier = String(req.body.identifier || req.body.email || req.body.phone || '');
    const result = await customerAuthService.login(
      { identifier, password: req.body.password },
      sessionMeta(req),
    );
    customerAuthService.setSessionCookie(res, result.rawToken);
    sendSuccess(res, { customer: result.customer }, 'Logged in');
  }),
);

router.post(
  '/google',
  credentialLimiter,
  validateBody(googleLoginSchema),
  asyncHandler(async (req, res: Response) => {
    const result = await customerAuthService.loginWithGoogle(
      req.body.credential,
      sessionMeta(req),
    );
    customerAuthService.setSessionCookie(res, result.rawToken);
    sendSuccess(res, { customer: result.customer }, 'Logged in');
  }),
);

router.get(
  '/me',
  authenticateCustomer,
  asyncHandler(async (req: CustomerAuthenticatedRequest, res: Response) => {
    sendSuccess(res, { customer: req.customer }, 'OK');
  }),
);

router.post(
  '/change-password',
  authenticateCustomer,
  credentialLimiter,
  validateBody(changePasswordSchema),
  asyncHandler(async (req: CustomerAuthenticatedRequest, res: Response) => {
    if (!req.customer?.id) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }
    await customerAuthService.changePassword(req.customer.id, req.body);
    sendSuccess(res, null, 'Password updated');
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res: Response) => {
    const token = req.cookies?.[customerAuthService.cookieName] as string | undefined;
    await customerAuthService.logout(token);
    customerAuthService.clearSessionCookie(res);
    sendSuccess(res, null, 'Logged out');
  }),
);

router.post(
  '/logout-all',
  authenticateCustomer,
  asyncHandler(async (req: CustomerAuthenticatedRequest, res: Response) => {
    if (req.customer?.id) {
      await customerAuthService.logoutAll(req.customer.id);
    }
    customerAuthService.clearSessionCookie(res);
    sendSuccess(res, null, 'Logged out from all devices');
  }),
);

export default router;
