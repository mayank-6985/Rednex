import { timingSafeEqual } from 'node:crypto';
import { type ApiErrorCode } from '@sanolet/contracts';
import { NextResponse } from 'next/server';

export const SESSION_COOKIE_NAME = 'snl_session';

export function isOriginAllowed(origin: string | null, allowedOrigins: readonly string[]): boolean {
  if (!origin) return false;
  return allowedOrigins.includes(origin);
}

function safeTokenEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifyMutationSecurity(
  request: Request,
  allowedOrigins: readonly string[],
  expectedCsrfToken: string | null,
): { ok: true } | { ok: false; message: string } {
  const origin = request.headers.get('origin');
  if (origin && !isOriginAllowed(origin, allowedOrigins)) {
    return { ok: false, message: 'Cross-origin request denied.' };
  }

  const providedCsrf = request.headers.get('x-csrf-token');
  const requestedWith = request.headers.get('x-requested-with');
  if (expectedCsrfToken) {
    if (!providedCsrf || !safeTokenEquals(providedCsrf, expectedCsrfToken)) {
      return { ok: false, message: 'Invalid or missing CSRF token.' };
    }
  } else if (requestedWith !== 'XMLHttpRequest' && !origin) {
    return { ok: false, message: 'Missing required security header.' };
  }

  return { ok: true };
}

export function buildSecurityHeaders(
  origin: string | null,
  allowedOrigins: readonly string[],
  isProduction: boolean,
): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'no-store',
  };
  if (isProduction) {
    headers['Strict-Transport-Security'] = 'max-age=63072000; includeSubDomains; preload';
  }
  if (origin && isOriginAllowed(origin, allowedOrigins)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
    headers['Access-Control-Allow-Methods'] = 'GET,POST,PATCH,PUT,DELETE,OPTIONS';
    headers['Access-Control-Allow-Headers'] =
      'Content-Type,Authorization,X-CSRF-Token,X-Requested-With';
    headers.Vary = 'Origin';
  }
  return headers;
}

export function jsonOk<T>(
  data: T,
  init: { status?: number; meta?: unknown; headers?: Record<string, string> } = {},
) {
  const body = init.meta ? { success: true, data, meta: init.meta } : { success: true, data };
  return NextResponse.json(body, {
    status: init.status ?? 200,
    headers: init.headers,
  });
}

export function jsonError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options: { fieldErrors?: Record<string, string[]>; headers?: Record<string, string> } = {},
) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code,
        message,
        ...(options.fieldErrors ? { fieldErrors: options.fieldErrors } : {}),
      },
    },
    { status, headers: options.headers },
  );
}

export function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function extractSessionToken(request: Request): string | null {
  const cookieToken = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  if (cookieToken) return cookieToken;

  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return null;
  const token = match[1]?.trim();
  return token && token.length > 0 ? token : null;
}

export function serializeSessionCookie(
  rawToken: string,
  maxAgeSeconds: number,
  secure: boolean,
  sameSite: 'lax' | 'none' = 'lax',
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'HttpOnly',
    sameSite === 'none' ? 'SameSite=None' : 'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie(secure: boolean, sameSite: 'lax' | 'none' = 'lax'): string {
  return serializeSessionCookie('', 0, secure, sameSite);
}
