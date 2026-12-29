import { LoginRequestSchema } from '@sanolet/contracts';
import { getEnv } from '@/config/env';
import { connectToDatabase } from '@/db/connection';
import { parseJsonBody } from '@/lib/validation';
import {
  buildSecurityHeaders,
  jsonError,
  jsonOk,
  serializeSessionCookie,
  verifyMutationSecurity,
} from '@/middleware/security';
import { createPreflightHandler, handleRouteError } from '@/middleware/withAuth';
import { authService, SESSION_TTL_SECONDS } from '@/services/auth.service';

export const runtime = 'nodejs';
export const OPTIONS = createPreflightHandler();

export async function POST(request: Request) {
  const env = getEnv();
  const securityHeaders = buildSecurityHeaders(
    request.headers.get('origin'),
    env.allowedWebOrigins,
    env.nodeEnv === 'production',
  );

  const originCheck = verifyMutationSecurity(request, env.allowedWebOrigins, null);
  if (!originCheck.ok) {
    return jsonError(403, 'CSRF_VALIDATION_FAILED', originCheck.message, {
      headers: securityHeaders,
    });
  }

  try {
    await connectToDatabase();
    const input = await parseJsonBody(request, LoginRequestSchema);
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const userAgent = request.headers.get('user-agent') || '';
    const { session, rawToken } = await authService.login(input, { ip, userAgent });
    // Cross-site static frontends (e.g. separate *.onrender.com domains) may have third-party
    // cookies blocked on mobile WebKit/browsers; return opaque session token for Bearer fallback.
    const responseSession =
      env.cookieSameSite === 'none' ? { ...session, sessionToken: rawToken } : session;

    return jsonOk(responseSession, {
      headers: {
        ...securityHeaders,
        'Set-Cookie': serializeSessionCookie(
          rawToken,
          SESSION_TTL_SECONDS,
          env.cookieSecure,
          env.cookieSameSite,
        ),
      },
    });
  } catch (err) {
    return handleRouteError(err, securityHeaders);
  }
}
