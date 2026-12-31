import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/config/env';
import {
  generateSessionToken,
  generateTemporaryPassword,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '@/lib/crypto';
import {
  getCachedRolePermissions,
  invalidatePermissionCache,
  setCachedRolePermissions,
} from '@/lib/permissionCache';
import { escapeRegex } from '@/lib/queryHelpers';
import {
  checkLoginRateLimit,
  resetLoginRateLimit,
  resetLoginRateLimitByEmail,
} from '@/lib/rateLimiter';
import {
  buildSecurityHeaders,
  clearSessionCookie,
  extractSessionToken,
  isOriginAllowed,
  parseCookieHeader,
  serializeSessionCookie,
  verifyMutationSecurity,
} from '@/middleware/security';
import { handleRouteError } from '@/middleware/withAuth';

describe('API security, crypto, env, and permission cache unit tests', () => {
  it('validates env variables strictly and rejects short session secret', () => {
    const valid = parseEnv({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/?replicaSet=rs0',
      MONGODB_DB_NAME: 'sanolet_test',
      SESSION_SECRET: 'a-very-long-32-character-plus-secret-key',
      ALLOWED_WEB_ORIGINS: 'http://127.0.0.1:5173,http://localhost:5173',
      COOKIE_SECURE: 'false',
      NODE_ENV: 'test',
    });
    expect(valid.allowedWebOrigins).toEqual(['http://127.0.0.1:5173', 'http://localhost:5173']);
    expect(valid.cookieSecure).toBe(false);
    expect(valid.cookieSameSite).toBe('lax');

    const crossSite = parseEnv({
      MONGODB_URI: 'mongodb://127.0.0.1:27017/?replicaSet=rs0',
      SESSION_SECRET: 'a-very-long-32-character-plus-secret-key',
      COOKIE_SECURE: 'true',
      COOKIE_SAME_SITE: 'none',
      NODE_ENV: 'production',
    });
    expect(crossSite.cookieSameSite).toBe('none');

    expect(() =>
      parseEnv({
        MONGODB_URI: 'mongodb://127.0.0.1:27017/?replicaSet=rs0',
        SESSION_SECRET: 'a-very-long-32-character-plus-secret-key',
        COOKIE_SECURE: 'false',
        COOKIE_SAME_SITE: 'none',
      }),
    ).toThrow(/COOKIE_SECURE=true/);

    expect(() =>
      parseEnv({
        MONGODB_URI: 'mongodb://127.0.0.1:27017',
        SESSION_SECRET: 'short',
      }),
    ).toThrow();
  });

  it('hashes and verifies passwords using argon2id and generates secure opaque tokens', async () => {
    const hash = await hashPassword('StrongPass1!');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, 'StrongPass1!')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass1!')).toBe(false);

    const token = generateSessionToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(hashSessionToken(token)).not.toBe(token);
    expect(hashSessionToken(token)).toHaveLength(64);

    const temp = generateTemporaryPassword();
    expect(temp.length).toBeGreaterThanOrEqual(12);
    expect(temp).toMatch(/[A-Z]/);
    expect(temp).toMatch(/[a-z]/);
    expect(temp).toMatch(/[0-9]/);
    expect(temp).toMatch(/[^A-Za-z0-9]/);
  });

  it('caches and invalidates role permissions cleanly with TTL expiry', () => {
    invalidatePermissionCache();
    expect(getCachedRolePermissions('role-1')).toBeNull();

    setCachedRolePermissions('role-1', ['dashboard:read'], 10_000, 1_000);
    expect(getCachedRolePermissions('role-1', 5_000)).toEqual(['dashboard:read']);
    expect(getCachedRolePermissions('role-1', 12_000)).toBeNull();

    setCachedRolePermissions('role-2', ['users:read'], 10_000, 1_000);
    setCachedRolePermissions('role-3', ['workflow:manage'], 10_000, 1_000);
    invalidatePermissionCache('role-2');
    expect(getCachedRolePermissions('role-2', 2_000)).toBeNull();
    expect(getCachedRolePermissions('role-3', 2_000)).toEqual(['workflow:manage']);
    invalidatePermissionCache();
    expect(getCachedRolePermissions('role-3', 2_000)).toBeNull();
  });

  it('escapes regex metacharacters to prevent ReDoS/operator abuse in search', () => {
    expect(escapeRegex('a.*+?^${}()|[]\\b')).toBe('a\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\b');
  });

  it('tracks login rate limit per key with 1-minute window and resets cleanly', () => {
    const key = '127.0.0.1:test@sanolet.com';
    resetLoginRateLimit(key);
    for (let i = 0; i < 5; i += 1) {
      expect(checkLoginRateLimit(key, 1_000 + i).allowed).toBe(true);
    }
    expect(checkLoginRateLimit(key, 2_000).allowed).toBe(false);
    expect(checkLoginRateLimit(key, 2_000 + 61 * 1000).allowed).toBe(true);
    resetLoginRateLimit(key);

    for (let i = 0; i < 5; i += 1) {
      expect(checkLoginRateLimit(key, 1_000 + i).allowed).toBe(true);
    }
    expect(checkLoginRateLimit(key, 2_000).allowed).toBe(false);
    resetLoginRateLimitByEmail('TEST@sanolet.com');
    expect(checkLoginRateLimit(key, 2_000).allowed).toBe(true);
    resetLoginRateLimit(key);
  });

  it('validates CORS origin allowlist and mutation CSRF/Origin checks', async () => {
    const allowed = ['http://127.0.0.1:5173', 'http://localhost:5173'];
    expect(isOriginAllowed('http://127.0.0.1:5173', allowed)).toBe(true);
    expect(isOriginAllowed('https://evil.example', allowed)).toBe(false);

    const goodReq = new Request('http://127.0.0.1:3001/api/users', {
      method: 'POST',
      headers: {
        origin: 'http://127.0.0.1:5173',
        'x-csrf-token': 'tok-123',
        'x-requested-with': 'XMLHttpRequest',
      },
    });
    expect(verifyMutationSecurity(goodReq, allowed, 'tok-123').ok).toBe(true);

    const badOrigin = new Request('http://127.0.0.1:3001/api/users', {
      method: 'POST',
      headers: {
        origin: 'https://attacker.example',
        'x-csrf-token': 'tok-123',
      },
    });
    expect(verifyMutationSecurity(badOrigin, allowed, 'tok-123').ok).toBe(false);

    const badCsrf = new Request('http://127.0.0.1:3001/api/users', {
      method: 'POST',
      headers: {
        origin: 'http://127.0.0.1:5173',
        'x-csrf-token': 'wrong',
      },
    });
    expect(verifyMutationSecurity(badCsrf, allowed, 'tok-123').ok).toBe(false);

    const noHeaders = new Request('http://127.0.0.1:3001/api/auth/login', { method: 'POST' });
    expect(verifyMutationSecurity(noHeaders, allowed, null).ok).toBe(false);

    expect(isOriginAllowed(null, allowed)).toBe(false);
    expect(parseCookieHeader(null, 'snl_session')).toBeNull();
    expect(parseCookieHeader('other=1; snl_session=abc%20123', 'snl_session')).toBe('abc 123');
    expect(parseCookieHeader('other=1', 'snl_session')).toBeNull();
    expect(serializeSessionCookie('tok', 3600, true)).toContain('Secure');
    expect(serializeSessionCookie('tok', 3600, true, 'none')).toContain('SameSite=None');
    expect(clearSessionCookie(false)).toContain('Max-Age=0');
    expect(clearSessionCookie(true, 'none')).toContain('SameSite=None');

    const prodHeaders = buildSecurityHeaders('http://127.0.0.1:5173', allowed, true);
    expect(prodHeaders['Strict-Transport-Security']).toBeDefined();
    expect(prodHeaders['Access-Control-Allow-Origin']).toBe('http://127.0.0.1:5173');
    expect(prodHeaders['Access-Control-Allow-Headers']).toContain('Authorization');

    // extractSessionToken prefers httpOnly cookie, then falls back cleanly to Authorization: Bearer
    expect(
      extractSessionToken(
        new Request('http://127.0.0.1:3001/api/auth/me', {
          headers: { cookie: 'snl_session=cookie-tok', authorization: 'Bearer bearer-tok' },
        }),
      ),
    ).toBe('cookie-tok');
    expect(
      extractSessionToken(
        new Request('http://127.0.0.1:3001/api/auth/me', {
          headers: { authorization: 'Bearer bearer-tok-123' },
        }),
      ),
    ).toBe('bearer-tok-123');
    expect(
      extractSessionToken(
        new Request('http://127.0.0.1:3001/api/auth/me', {
          headers: { authorization: 'Bearer   ' },
        }),
      ),
    ).toBeNull();
    expect(
      extractSessionToken(
        new Request('http://127.0.0.1:3001/api/auth/me', {
          headers: { authorization: 'Basic abc' },
        }),
      ),
    ).toBeNull();

    expect(await verifyPassword('not-a-valid-argon2-hash', 'x')).toBe(false);
    expect(handleRouteError({ code: 11000 }, {}).status).toBe(409);
    const vErr = new Error('stale');
    vErr.name = 'VersionError';
    expect(handleRouteError(vErr, {}).status).toBe(409);
    expect(handleRouteError(new Error('boom'), {}).status).toBe(500);
  });
});
