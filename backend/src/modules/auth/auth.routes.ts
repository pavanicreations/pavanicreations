import { Router, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { authService } from './auth.service';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginChangePasswordSchema,
  loginSchema,
  refreshTokenSchema,
  resetPasswordSchema,
} from './auth.schema';
import { validateBody } from '@/middleware/validate';
import { asyncHandler } from '@/middleware/validate';
import { authenticateAdmin, AuthenticatedRequest } from '@/middleware/auth';
import { sendSuccess } from '@/shared/api-response';
import { Request } from 'express';

const router = Router();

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

router.post(
  '/login',
  credentialLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const identifier = String(req.body.identifier || req.body.email || req.body.phone || '');
    const result = await authService.login(identifier, req.body.password);
    authService.setAuthCookies(res, result.accessToken, result.refreshToken);
    sendSuccess(res, { admin: result.admin }, 'Login successful');
  }),
);

router.post(
  '/forgot-password',
  credentialLimiter,
  validateBody(forgotPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.forgotPassword(req.body.email);
    sendSuccess(res, result, result.message);
  }),
);

router.post(
  '/reset-password',
  credentialLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    sendSuccess(res, null, 'Password updated. Sign in with your new password.');
  }),
);

router.post(
  '/change-password-from-login',
  credentialLimiter,
  validateBody(loginChangePasswordSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const result = await authService.changePasswordWithEmail(req.body.email, {
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });
    sendSuccess(
      res,
      result,
      result.emailSent
        ? `Password updated. Confirmation emailed to ${result.email}`
        : 'Password updated. Could not send confirmation email — check SMTP settings.',
    );
  }),
);

router.post(
  '/change-password',
  authenticateAdmin,
  validateBody(changePasswordSchema),
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    const adminId = req.admin?.id;
    if (!adminId) {
      res.status(401).json({ success: false, message: 'Authentication required' });
      return;
    }

    const result = await authService.changePassword(adminId, {
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });

    sendSuccess(
      res,
      result,
      result.emailSent
        ? `Password updated. Confirmation emailed to ${result.email}`
        : 'Password updated. Could not send confirmation email — check SMTP settings.',
    );
  }),
);

router.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const token = req.cookies?.refreshToken || req.body.refreshToken;
    if (!token) {
      res.status(401).json({ success: false, message: 'Refresh token required' });
      return;
    }
    const result = await authService.refresh(token);
    authService.setAuthCookies(res, result.accessToken, result.refreshToken);
    sendSuccess(res, null, 'Token refreshed');
  }),
);

router.post(
  '/logout',
  authenticateAdmin,
  asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
    authService.clearAuthCookies(res);
    sendSuccess(res, null, 'Logged out successfully');
  }),
);

router.get(
  '/me',
  authenticateAdmin,
  asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
    sendSuccess(res, { admin: req.admin }, 'Admin profile');
  }),
);

export default router;
