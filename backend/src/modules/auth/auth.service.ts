import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Response } from 'express';
import { prisma } from '@/config/database';
import { env } from '@/config/env';
import { ApiError } from '@/shared/api-response';
import { JwtPayload } from '@/middleware/auth';
import { emailService } from '@/integrations/email.service';
import { logger } from '@/utils/logger';
import { STORE_MANAGER_ROLE } from '@/shared/admin-roles';
import { parseLoginIdentifier } from '@/utils/login-identifier';

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  // lax allows API cookies on cross-port localhost and normal SPA navigations
  sameSite: 'lax' as const,
  path: '/',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPasswordUpdatedEmail(input: {
  adminName: string;
  adminEmail: string;
  newPassword: string;
}): { subject: string; html: string; text: string } {
  const name = escapeHtml(input.adminName.split(' ')[0] || input.adminName || 'Admin');
  const email = escapeHtml(input.adminEmail);
  const password = escapeHtml(input.newPassword);
  const loginUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/login`;
  const subject = 'Your Pavani Creations password was updated';

  const text = [
    `Hi ${input.adminName || 'Admin'},`,
    '',
    'Your password has been updated successfully.',
    '',
    `Email: ${input.adminEmail}`,
    `Updated password: ${input.newPassword}`,
    '',
    `Login: ${loginUrl}`,
    '',
    'If you did not make this change, contact support immediately.',
  ].join('\n');

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f7efe3;font-family:Georgia,serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7efe3;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #efe8dc;">
          <tr>
            <td style="padding:28px 28px 8px;">
              <p style="margin:0;color:#b8944a;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">Pavani Creations</p>
              <h1 style="margin:10px 0 0;color:#1c1612;font-size:22px;font-weight:normal;">Password updated</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 24px;color:#5c4c3f;font-size:15px;line-height:1.6;">
              <p style="margin:0;">Hi ${name},</p>
              <p style="margin:12px 0 0;">Your password has been updated successfully. Keep this email for your records.</p>
              <table role="presentation" width="100%" style="margin:20px 0;background:#faf6ef;border:1px solid #efe8dc;">
                <tr>
                  <td style="padding:16px;">
                    <p style="margin:0;color:#8a7a6b;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">Email</p>
                    <p style="margin:6px 0 0;color:#1c1612;font-size:15px;">${email}</p>
                    <p style="margin:16px 0 0;color:#8a7a6b;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">Updated password</p>
                    <p style="margin:6px 0 0;color:#1c1612;font-size:18px;font-family:ui-monospace,Menlo,monospace;letter-spacing:0.04em;">${password}</p>
                  </td>
                </tr>
              </table>
              <p style="margin:0;">
                <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 20px;background:#1c1612;color:#f7efe3;text-decoration:none;font-size:13px;">Sign in</a>
              </p>
              <p style="margin:18px 0 0;color:#8a7a6b;font-size:13px;">If you did not make this change, contact support immediately.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export class AuthService {
  private async findAdminForLogin(identifier: string) {
    const parsed = parseLoginIdentifier(identifier);
    if (!parsed) return null;

    if (parsed.kind === 'email') {
      return prisma.admin.findFirst({
        where: { email: parsed.value, isActive: true, deletedAt: null },
      });
    }

    const stores = await prisma.store.findMany({
      where: { deletedAt: null, isActive: true, phone: { not: null } },
      select: { id: true, phone: true },
    });
    const storeIds = stores
      .filter((store) => parseLoginIdentifier(store.phone ?? '')?.value === parsed.value)
      .map((store) => store.id);
    if (storeIds.length === 0) return null;

    const managers = await prisma.admin.findMany({
      where: {
        storeId: { in: storeIds },
        role: STORE_MANAGER_ROLE,
        isActive: true,
        deletedAt: null,
      },
    });
    return managers.length === 1 ? managers[0] : managers;
  }

  async login(identifier: string, password: string): Promise<{
    admin: { id: string; email: string; name: string; role: string; storeId: string | null };
    accessToken: string;
    refreshToken: string;
  }> {
    const found = await this.findAdminForLogin(identifier);
    const candidates = Array.isArray(found) ? found : found ? [found] : [];

    let admin: (typeof candidates)[number] | undefined = candidates[0];
    if (candidates.length > 1) {
      admin = undefined;
      for (const candidate of candidates) {
        if (await bcrypt.compare(password, candidate.passwordHash)) {
          admin = candidate;
          break;
        }
      }
    } else if (admin) {
      const isValid = await bcrypt.compare(password, admin.passwordHash);
      if (!isValid) admin = undefined;
    }

    if (!admin) {
      throw new ApiError(401, 'Invalid credentials');
    }

    await prisma.admin.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    if (admin.role === STORE_MANAGER_ROLE && !admin.storeId) {
      throw new ApiError(403, 'This store account is not linked to a store');
    }

    const payload: JwtPayload = {
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      name: admin.name,
      storeId: admin.storeId,
    };

    const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    } as jwt.SignOptions);

    const refreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: '3h',
    } as jwt.SignOptions);

    return {
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        storeId: admin.storeId,
      },
      accessToken,
      refreshToken,
    };
  }

  async changePasswordWithEmail(
    email: string,
    data: { currentPassword: string; newPassword: string },
  ): Promise<{ emailSent: boolean; email: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const admin = await prisma.admin.findFirst({
      where: { email: normalizedEmail, isActive: true, deletedAt: null },
    });
    if (!admin) {
      throw new ApiError(401, 'Invalid credentials');
    }
    return this.changePassword(admin.id, data);
  }

  async changePassword(
    adminId: string,
    data: { currentPassword: string; newPassword: string },
  ): Promise<{ emailSent: boolean; email: string }> {
    const admin = await prisma.admin.findFirst({
      where: { id: adminId, isActive: true, deletedAt: null },
    });
    if (!admin) {
      throw new ApiError(404, 'Admin account not found');
    }

    const isValid = await bcrypt.compare(data.currentPassword, admin.passwordHash);
    if (!isValid) {
      throw new ApiError(401, 'Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(data.newPassword, 12);
    await prisma.admin.update({
      where: { id: admin.id },
      data: { passwordHash },
    });

    const mail = buildPasswordUpdatedEmail({
      adminName: admin.name,
      adminEmail: admin.email,
      newPassword: data.newPassword,
    });

    const emailSent = await emailService.send({
      to: admin.email,
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    });

    if (!emailSent) {
      logger.warn('Admin password updated but confirmation email was not sent', {
        adminId: admin.id,
        email: admin.email,
      });
    }

    return { emailSent, email: admin.email };
  }

  async forgotPassword(email: string): Promise<{ message: string; resetUrl?: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const message = 'If an account exists for that email, we sent a reset link.';

    const admin = await prisma.admin.findFirst({
      where: { email: normalizedEmail, isActive: true, deletedAt: null },
    });
    const customer = admin
      ? null
      : await prisma.customer.findFirst({
          where: { loginEmail: normalizedEmail, deletedAt: null },
        });

    if (!admin && !customer) {
      return { message };
    }

    const kind = admin ? 'admin' : 'customer';
    const accountId = admin?.id ?? customer!.id;
    const fingerprint = (admin?.passwordHash ?? customer?.passwordHash ?? 'none').slice(0, 16);
    const token = jwt.sign(
      { purpose: 'password-reset', kind, sub: accountId, fp: fingerprint },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '1h' },
    );
    const resetUrl = `${env.FRONTEND_URL.replace(/\/$/, '')}/reset-password?token=${encodeURIComponent(token)}`;
    const name = admin?.name || customer?.name || 'there';

    const emailSent = await emailService.send({
      to: normalizedEmail,
      subject: 'Reset your Pavani Creations password',
      text: [
        `Hi ${name},`,
        '',
        'Use this link to reset your password. It expires in 1 hour.',
        resetUrl,
        '',
        'If you did not ask for this, you can ignore this email.',
      ].join('\n'),
      html: `<p>Hi ${escapeHtml(name)},</p>
<p>Use this link to reset your password. It expires in 1 hour.</p>
<p><a href="${escapeHtml(resetUrl)}">Reset password</a></p>
<p>If you did not ask for this, you can ignore this email.</p>`,
    });

    if (!emailSent) {
      logger.warn('Password reset email was not sent', { email: normalizedEmail, kind });
      if (env.NODE_ENV === 'development') {
        return { message, resetUrl };
      }
    }

    return { message };
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    let payload: { purpose?: string; kind?: string; sub?: string; fp?: string };
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as typeof payload;
    } catch {
      throw new ApiError(400, 'This reset link is invalid or has expired');
    }

    if (payload.purpose !== 'password-reset' || !payload.sub || !payload.kind) {
      throw new ApiError(400, 'This reset link is invalid or has expired');
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    if (payload.kind === 'admin') {
      const admin = await prisma.admin.findFirst({
        where: { id: payload.sub, isActive: true, deletedAt: null },
      });
      if (!admin || admin.passwordHash.slice(0, 16) !== payload.fp) {
        throw new ApiError(400, 'This reset link is invalid or has expired');
      }
      await prisma.admin.update({
        where: { id: admin.id },
        data: { passwordHash },
      });
      return;
    }

    if (payload.kind === 'customer') {
      const customer = await prisma.customer.findFirst({
        where: { id: payload.sub, deletedAt: null },
      });
      const fingerprint = (customer?.passwordHash ?? 'none').slice(0, 16);
      if (!customer || fingerprint !== payload.fp) {
        throw new ApiError(400, 'This reset link is invalid or has expired');
      }
      await prisma.customer.update({
        where: { id: customer.id },
        data: { passwordHash },
      });
      return;
    }

    throw new ApiError(400, 'This reset link is invalid or has expired');
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    try {
      const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as JwtPayload;

      const admin = await prisma.admin.findFirst({
        where: { id: decoded.sub, isActive: true, deletedAt: null },
      });

      if (!admin) {
        throw new ApiError(401, 'Invalid refresh token');
      }

      const payload: JwtPayload = {
        sub: admin.id,
        email: admin.email,
        role: admin.role,
        name: admin.name,
        storeId: admin.storeId,
      };

      const newAccessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
        expiresIn: env.JWT_ACCESS_EXPIRES_IN,
      } as jwt.SignOptions);

      const newRefreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
        expiresIn: '3h',
      } as jwt.SignOptions);

      return { accessToken: newAccessToken, refreshToken: newRefreshToken };
    } catch {
      throw new ApiError(401, 'Invalid or expired refresh token');
    }
  }

  setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
    res.cookie('accessToken', accessToken, {
      ...COOKIE_OPTIONS,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie('refreshToken', refreshToken, {
      ...COOKIE_OPTIONS,
      maxAge: 3 * 60 * 60 * 1000,
    });
  }

  clearAuthCookies(res: Response): void {
    res.clearCookie('accessToken', COOKIE_OPTIONS);
    res.clearCookie('refreshToken', COOKIE_OPTIONS);
  }
}

export const authService = new AuthService();
