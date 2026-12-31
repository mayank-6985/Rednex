import {
  type AuthSessionDto,
  type ChangePasswordRequest,
  type LoginRequest,
  resolveEffectivePermissions,
} from '@sanolet/contracts';
import {
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '@/lib/crypto';
import { AppError } from '@/lib/errors';
import {
  checkLoginRateLimit,
  resetLoginRateLimit,
  resetLoginRateLimitByEmail,
} from '@/lib/rateLimiter';
import { roleRepository } from '@/repositories/role.repository';
import { sessionRepository } from '@/repositories/session.repository';
import { userRepository } from '@/repositories/user.repository';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 1 * 60 * 1000;
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export const authService = {
  async login(
    input: LoginRequest,
    meta: { ip: string; userAgent: string },
  ): Promise<{ session: AuthSessionDto; rawToken: string }> {
    const rateKey = `${meta.ip}:${input.email}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      throw new AppError({
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many login attempts. Please wait 1 minute and try again.',
      });
    }

    const user = await userRepository.findByEmail(input.email);
    if (!user) {
      throw new AppError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new AppError({
        status: 423,
        code: 'ACCOUNT_LOCKED',
        message:
          'Account temporarily locked after repeated failed attempts. Please wait 1 minute and try again.',
      });
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      const priorFailures =
        user.lockedUntil && user.lockedUntil.getTime() <= Date.now() ? 0 : user.failedLoginAttempts;
      const nextFailures = priorFailures + 1;
      const lockedUntil =
        nextFailures >= MAX_FAILED_ATTEMPTS ? new Date(Date.now() + LOCKOUT_MS) : null;
      await userRepository.updateLoginFailure(user._id, nextFailures, lockedUntil);
      throw new AppError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }

    if (user.status !== 'active') {
      throw new AppError({
        status: 403,
        code: 'ACCOUNT_INACTIVE',
        message: 'Your account has been deactivated. Contact an administrator.',
      });
    }

    await userRepository.clearLoginFailures(user._id);
    resetLoginRateLimit(rateKey);

    const role = await roleRepository.findById(user.roleId);
    const permissions = Array.from(
      resolveEffectivePermissions(role?.permissions ?? [], user.status === 'active'),
    );

    const rawToken = generateSessionToken();
    const csrfToken = generateCsrfToken();
    await sessionRepository.create({
      tokenHash: hashSessionToken(rawToken),
      csrfToken,
      userId: user._id,
      expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      rawToken,
      session: {
        csrfToken,
        user: {
          id: user._id.toHexString(),
          name: user.name,
          email: user.email,
          roleId: user.roleId.toHexString(),
          roleKey: role?.key ?? 'unknown',
          roleName: role?.name ?? 'Unknown Role',
          plantScope: user.plantScope,
          status: user.status,
          mustChangePassword: user.mustChangePassword,
          permissions,
        },
      },
    };
  },

  async logout(rawToken: string | null): Promise<void> {
    if (!rawToken) return;
    await sessionRepository.deleteByTokenHash(hashSessionToken(rawToken));
  },

  async changePassword(userId: string, input: ChangePasswordRequest): Promise<void> {
    const user = await userRepository.findById(userId);
    if (!user || user.status !== 'active') {
      throw new AppError({ status: 404, code: 'NOT_FOUND', message: 'User not found.' });
    }
    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AppError({
        status: 400,
        code: 'INVALID_CREDENTIALS',
        message: 'Current password is incorrect.',
      });
    }
    const passwordHash = await hashPassword(input.newPassword);
    await userRepository.updatePassword(user._id, passwordHash, false);
    resetLoginRateLimitByEmail(user.email);
  },
};
