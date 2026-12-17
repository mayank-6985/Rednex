import { type AuthUserDto, hasPermission, resolveEffectivePermissions } from '@sanolet/contracts';
import { getEnv } from '@/config/env';
import { connectToDatabase } from '@/db/connection';
import { AppError, isDuplicateKeyError, isVersionError } from '@/lib/errors';
import { hashSessionToken } from '@/lib/crypto';
import { logger } from '@/lib/logger';
import { getCachedRolePermissions, setCachedRolePermissions } from '@/lib/permissionCache';
import { roleRepository } from '@/repositories/role.repository';
import { sessionRepository } from '@/repositories/session.repository';
import { userRepository } from '@/repositories/user.repository';
import {
  buildSecurityHeaders,
  jsonError,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifyMutationSecurity,
} from './security';

const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;
const SLIDING_REFRESH_THRESHOLD_MS = 4 * 60 * 60 * 1000;
const MUTATION_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

export interface AuthenticatedContext {
  user: AuthUserDto;
  permissions: ReadonlySet<string>;
  sessionId: string;
  sessionTokenHash: string;
  csrfToken: string;
  securityHeaders: Record<string, string>;
}

export interface WithAuthOptions {
  permission?: string;
  allowPasswordChangePending?: boolean;
}

export function createPreflightHandler() {
  return (request: Request) => {
    const env = getEnv();
    const headers = buildSecurityHeaders(
      request.headers.get('origin'),
      env.allowedWebOrigins,
      env.nodeEnv === 'production',
    );
    return new Response(null, { status: 204, headers });
  };
}

export function handleRouteError(err: unknown, securityHeaders: Record<string, string>) {
  if (err instanceof AppError) {
    return jsonError(err.status, err.code, err.message, {
      fieldErrors: err.fieldErrors,
      headers: securityHeaders,
    });
  }
  if (isDuplicateKeyError(err)) {
    return jsonError(409, 'CONFLICT', 'A record with that unique value already exists.', {
      headers: securityHeaders,
    });
  }
  if (isVersionError(err)) {
    return jsonError(
      409,
      'CONCURRENCY_CONFLICT',
      'This record was modified by another request. Refresh and try again.',
      { headers: securityHeaders },
    );
  }
  logger.error(
    { errName: err instanceof Error ? err.name : 'UnknownError' },
    'Unhandled API error',
  );
  return jsonError(500, 'INTERNAL_ERROR', 'An unexpected server error occurred.', {
    headers: securityHeaders,
  });
}

export async function resolveRolePermissions(roleId: string): Promise<{
  roleKey: string;
  roleName: string;
  permissions: string[];
} | null> {
  const cached = getCachedRolePermissions(roleId);
  const role = await roleRepository.findById(roleId);
  if (!role) return null;
  if (cached) {
    return { roleKey: role.key, roleName: role.name, permissions: cached };
  }
  setCachedRolePermissions(roleId, role.permissions);
  return { roleKey: role.key, roleName: role.name, permissions: [...role.permissions] };
}

export function withAuth<TParams extends Record<string, string> = Record<string, string>>(
  options: WithAuthOptions,
  handler: (
    request: Request,
    context: AuthenticatedContext,
    routeParams: TParams,
  ) => Response | Promise<Response>,
) {
  return async (request: Request, nextCtx: { params: Promise<TParams> }): Promise<Response> => {
    const env = getEnv();
    const securityHeaders = buildSecurityHeaders(
      request.headers.get('origin'),
      env.allowedWebOrigins,
      env.nodeEnv === 'production',
    );

    try {
      await connectToDatabase();

      const rawToken = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
      if (!rawToken) {
        return jsonError(401, 'UNAUTHORIZED', 'Please sign in to continue.', {
          headers: securityHeaders,
        });
      }

      const tokenHash = hashSessionToken(rawToken);
      const session = await sessionRepository.findActiveByTokenHash(tokenHash);
      if (!session) {
        return jsonError(401, 'UNAUTHORIZED', 'Your session has expired. Please sign in again.', {
          headers: securityHeaders,
        });
      }

      if (MUTATION_METHODS.has(request.method.toUpperCase())) {
        const csrfCheck = verifyMutationSecurity(request, env.allowedWebOrigins, session.csrfToken);
        if (!csrfCheck.ok) {
          return jsonError(403, 'CSRF_VALIDATION_FAILED', csrfCheck.message, {
            headers: securityHeaders,
          });
        }
      }

      const user = await userRepository.findById(session.userId);
      if (!user || user.status !== 'active') {
        await sessionRepository.deleteByTokenHash(tokenHash);
        return jsonError(401, 'UNAUTHORIZED', 'Your account is no longer active.', {
          headers: securityHeaders,
        });
      }

      const roleData = await resolveRolePermissions(user.roleId.toHexString());
      if (!roleData) {
        return jsonError(403, 'FORBIDDEN', 'Assigned role could not be resolved.', {
          headers: securityHeaders,
        });
      }

      const permissionSet = resolveEffectivePermissions(
        roleData.permissions,
        user.status === 'active',
      );

      if (user.mustChangePassword && !options.allowPasswordChangePending) {
        return jsonError(
          403,
          'PASSWORD_CHANGE_REQUIRED',
          'You must change your temporary password before continuing.',
          { headers: securityHeaders },
        );
      }

      if (options.permission && !hasPermission(permissionSet, options.permission)) {
        return jsonError(403, 'FORBIDDEN', 'You do not have permission to perform this action.', {
          headers: securityHeaders,
        });
      }

      // Sliding session renewal when more than half of the lifetime has elapsed.
      const remainingMs = session.expiresAt.getTime() - Date.now();
      if (remainingMs < SLIDING_REFRESH_THRESHOLD_MS) {
        void sessionRepository.extendExpiry(
          session._id,
          new Date(Date.now() + SESSION_DURATION_MS),
        );
      }

      const routeParams = await nextCtx.params;

      const authUser: AuthUserDto = {
        id: user._id.toHexString(),
        name: user.name,
        email: user.email,
        roleId: user.roleId.toHexString(),
        roleKey: roleData.roleKey,
        roleName: roleData.roleName,
        plantScope: user.plantScope,
        status: user.status,
        mustChangePassword: user.mustChangePassword,
        permissions: Array.from(permissionSet),
      };

      return await handler(
        request,
        {
          user: authUser,
          permissions: permissionSet,
          sessionId: session._id.toHexString(),
          sessionTokenHash: tokenHash,
          csrfToken: session.csrfToken,
          securityHeaders,
        },
        routeParams,
      );
    } catch (err) {
      return handleRouteError(err, securityHeaders);
    }
  };
}
