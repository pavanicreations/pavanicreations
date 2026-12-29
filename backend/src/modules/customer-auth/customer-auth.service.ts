import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { Response } from 'express';
import { OAuth2Client } from 'google-auth-library';
import { Prisma } from '@prisma/client';
import { prisma } from '@/config/database';
import { env } from '@/config/env';
import { ApiError } from '@/shared/api-response';
import { logger } from '@/utils/logger';
import { parseLoginIdentifier } from '@/utils/login-identifier';

const CUSTOMER_SESSION_COOKIE = 'customerSession';
/** ~10 years — sessions do not expire until logout */
const SESSION_COOKIE_MAX_AGE_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const BCRYPT_ROUNDS = 12;
/** Compared against when the email is unknown so response time does not reveal valid accounts. */
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

function customerCookieDomain(): string | undefined {
  if (env.NODE_ENV !== 'production') return undefined;
  try {
    const host = new URL(env.FRONTEND_URL).hostname.replace(/^www\./, '');
    if (!host || host === 'localhost' || host === '127.0.0.1') return undefined;
    return host;
  } catch {
    return undefined;
  }
}

const COOKIE_DOMAIN = customerCookieDomain();

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path: '/',
  ...(COOKIE_DOMAIN ? { domain: COOKIE_DOMAIN } : {}),
};

type SessionMeta = { userAgent?: string; ipAddress?: string };

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function formatCustomer(customer: {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
}) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

export class CustomerAuthService {
  cookieName = CUSTOMER_SESSION_COOKIE;
  private googleClient: OAuth2Client | null = null;

  setSessionCookie(res: Response, rawToken: string): void {
    res.cookie(CUSTOMER_SESSION_COOKIE, rawToken, {
      ...COOKIE_OPTIONS,
      maxAge: SESSION_COOKIE_MAX_AGE_MS,
    });
  }

  clearSessionCookie(res: Response): void {
    res.clearCookie(CUSTOMER_SESSION_COOKIE, COOKIE_OPTIONS);
  }

  private async createSession(customerId: string, meta: SessionMeta): Promise<string> {
    const rawToken = randomBytes(48).toString('base64url');
    await prisma.customerSession.create({
      data: {
        customerId,
        tokenHash: hashToken(rawToken),
        userAgent: meta.userAgent?.slice(0, 500) || null,
        ipAddress: meta.ipAddress?.slice(0, 64) || null,
        deviceLabel: null,
      },
    });
    return rawToken;
  }

  async register(
    data: { name: string; email: string; password: string },
    meta: SessionMeta,
  ) {
    const email = data.email;
    const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);
    const now = new Date();

    const existing = await prisma.customer.findUnique({ where: { loginEmail: email } });
    if (existing && !existing.deletedAt) {
      throw new ApiError(409, 'An account with this email already exists. Please log in.');
    }

    let customer;
    try {
      customer = existing
        ? // Previously removed account: start fresh with the new credentials.
          await prisma.customer.update({
            where: { id: existing.id },
            data: {
              name: data.name,
              email,
              passwordHash,
              googleId: null,
              deletedAt: null,
              lastLoginAt: now,
            },
          })
        : await prisma.customer.create({
            data: {
              name: data.name,
              email,
              loginEmail: email,
              passwordHash,
              source: 'MANUAL',
              lastLoginAt: now,
            },
          });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(409, 'An account with this email already exists. Please log in.');
      }
      throw error;
    }

    if (existing) {
      await this.logoutAll(customer.id);
    }
    const rawToken = await this.createSession(customer.id, meta);
    return { customer: formatCustomer(customer), rawToken };
  }

  async login(data: { identifier: string; password: string }, meta: SessionMeta) {
    const parsed = parseLoginIdentifier(data.identifier);
    if (!parsed) {
      throw new ApiError(400, 'Enter a valid email or 10-digit mobile number');
    }

    const customer =
      parsed.kind === 'email'
        ? await prisma.customer.findUnique({ where: { loginEmail: parsed.value } })
        : await prisma.customer.findUnique({ where: { phone: parsed.value } });
    const usable = customer && !customer.deletedAt ? customer : null;

    // Always run a bcrypt compare so timing does not reveal whether the account exists.
    const passwordOk = await bcrypt.compare(
      data.password,
      usable?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (usable && !usable.passwordHash && usable.googleId) {
      throw new ApiError(
        401,
        'This account uses Google sign-in. Please continue with Google.',
      );
    }
    if (!usable || !usable.passwordHash || !passwordOk) {
      throw new ApiError(401, 'Incorrect email, mobile number, or password');
    }

    await prisma.customer.update({
      where: { id: usable.id },
      data: { lastLoginAt: new Date() },
    });
    const rawToken = await this.createSession(usable.id, meta);
    return { customer: formatCustomer(usable), rawToken };
  }

  isGoogleConfigured(): boolean {
    return Boolean(env.GOOGLE_CLIENT_ID?.trim());
  }

  private async verifyGoogleCredential(credential: string) {
    const clientId = env.GOOGLE_CLIENT_ID?.trim();
    if (!clientId) {
      throw new ApiError(503, 'Google sign-in is not configured');
    }
    this.googleClient ??= new OAuth2Client(clientId);

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: credential,
        audience: clientId,
      });
      payload = ticket.getPayload();
    } catch (error) {
      logger.warn('Google credential verification failed', {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new ApiError(401, 'Google sign-in failed. Please try again.');
    }

    const email = payload?.email?.trim().toLowerCase();
    if (!payload?.sub || !email || !payload.email_verified) {
      throw new ApiError(401, 'Your Google account email is not verified.');
    }
    return {
      googleId: payload.sub,
      email,
      name: payload.name?.trim() || email.split('@')[0],
    };
  }

  async loginWithGoogle(credential: string, meta: SessionMeta) {
    const google = await this.verifyGoogleCredential(credential);
    const now = new Date();

    let customer = await prisma.customer.findUnique({ where: { googleId: google.googleId } });
    let revokeOtherSessions = false;

    if (!customer) {
      const byEmail = await prisma.customer.findUnique({ where: { loginEmail: google.email } });
      if (byEmail) {
        // Google verified this email, so it is safe to attach to the existing account.
        // Any password on it may have been set by someone who never proved they own the
        // email (we do not verify emails on sign-up), so invalidate it and old sessions.
        customer = await prisma.customer.update({
          where: { id: byEmail.id },
          data: {
            googleId: google.googleId,
            passwordHash: null,
            deletedAt: null,
            lastLoginAt: now,
          },
        });
        revokeOtherSessions = Boolean(byEmail.passwordHash);
      }
    }

    if (!customer) {
      try {
        customer = await prisma.customer.create({
          data: {
            name: google.name,
            email: google.email,
            loginEmail: google.email,
            googleId: google.googleId,
            source: 'MANUAL',
            lastLoginAt: now,
          },
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ApiError(409, 'Could not sign in with Google. Please try again.');
        }
        throw error;
      }
    } else if (!revokeOtherSessions) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: { deletedAt: null, lastLoginAt: now },
      });
    }

    if (revokeOtherSessions) {
      await this.logoutAll(customer.id);
    }
    const rawToken = await this.createSession(customer.id, meta);
    return { customer: formatCustomer(customer), rawToken };
  }

  async resolveSession(rawToken: string | undefined) {
    if (!rawToken?.trim()) return null;

    const session = await prisma.customerSession.findUnique({
      where: { tokenHash: hashToken(rawToken.trim()) },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            deletedAt: true,
          },
        },
      },
    });

    if (!session || session.revokedAt || session.customer.deletedAt) {
      return null;
    }

    // Touch lastSeen occasionally (best-effort, don't block auth)
    if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
      void prisma.customerSession
        .update({
          where: { id: session.id },
          data: { lastSeenAt: new Date() },
        })
        .catch(() => undefined);
    }

    return {
      sessionId: session.id,
      customer: formatCustomer(session.customer),
    };
  }

  async changePassword(
    customerId: string,
    data: { currentPassword?: string; newPassword: string },
  ): Promise<void> {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, deletedAt: null },
    });
    if (!customer) {
      throw new ApiError(404, 'Account not found');
    }

    if (customer.passwordHash) {
      const current = data.currentPassword ?? '';
      if (!current) {
        throw new ApiError(400, 'Current password is required');
      }
      const ok = await bcrypt.compare(current, customer.passwordHash);
      if (!ok) {
        throw new ApiError(401, 'Current password is incorrect');
      }
      if (current === data.newPassword) {
        throw new ApiError(400, 'New password must be different from the current password');
      }
    }

    await prisma.customer.update({
      where: { id: customer.id },
      data: { passwordHash: await bcrypt.hash(data.newPassword, BCRYPT_ROUNDS) },
    });
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken?.trim()) return;
    await prisma.customerSession.updateMany({
      where: {
        tokenHash: hashToken(rawToken.trim()),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(customerId: string): Promise<void> {
    await prisma.customerSession.updateMany({
      where: { customerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export const customerAuthService = new CustomerAuthService();
