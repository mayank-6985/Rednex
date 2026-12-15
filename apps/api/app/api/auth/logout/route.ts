import { getEnv } from '@/config/env';
import { connectToDatabase } from '@/db/connection';
import {
  buildSecurityHeaders,
  clearSessionCookie,
  jsonError,
  jsonOk,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifyMutationSecurity,
} from '@/middleware/security';
import { createPreflightHandler, handleRouteError } from '@/middleware/withAuth';
import { authService } from '@/services/auth.service';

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
    const rawToken = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
    await authService.logout(rawToken);
    return jsonOk(
      { message: 'Signed out.' },
      {
        headers: {
          ...securityHeaders,
          'Set-Cookie': clearSessionCookie(env.cookieSecure, env.cookieSameSite),
        },
      },
    );
  } catch (err) {
    return handleRouteError(err, securityHeaders);
  }
}
