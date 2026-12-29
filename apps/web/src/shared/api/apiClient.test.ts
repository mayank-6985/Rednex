import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { server } from '@/tests/msw/server';
import {
  ApiError,
  apiRequest,
  clearAuthTokens,
  configureApiClient,
  setCsrfToken,
  setSessionToken,
} from './apiClient';

describe('apiClient', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearAuthTokens();
    configureApiClient({ onUnauthorized: undefined, baseUrl: '', timeoutMs: 5000 });
  });

  it('sends credentials, JSON headers, CSRF token, and validates response with zod schema', async () => {
    let seenHeaders = new Headers();
    server.use(
      http.post('/api/test-item', ({ request }) => {
        seenHeaders = request.headers;
        return HttpResponse.json({ success: true, data: { id: 'abc', count: 3 } });
      }),
    );

    setCsrfToken('csrf-token-123');
    const result = await apiRequest('/api/test-item', {
      method: 'POST',
      body: { name: 'Alpha' },
      schema: z.object({ id: z.string(), count: z.number() }),
    });

    expect(result.data).toEqual({ id: 'abc', count: 3 });
    expect(seenHeaders.get('x-csrf-token')).toBe('csrf-token-123');
    expect(seenHeaders.get('x-requested-with')).toBe('XMLHttpRequest');
    expect(seenHeaders.get('content-type')).toContain('application/json');
  });

  it('normalizes backend error envelopes into typed ApiError with fieldErrors', async () => {
    server.use(
      http.post('/api/test-fail', () =>
        HttpResponse.json(
          {
            success: false,
            error: {
              code: 'EMAIL_ALREADY_EXISTS',
              message: 'That email address is already registered.',
              fieldErrors: { email: ['Already in use'] },
            },
          },
          { status: 409 },
        ),
      ),
    );

    await expect(
      apiRequest('/api/test-fail', {
        method: 'POST',
        body: { email: 'dup@sanolet.com' },
        schema: z.unknown(),
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'That email address is already registered.',
      fieldErrors: { email: ['Already in use'] },
    });
  });

  it('triggers global onUnauthorized callback on 401 responses (except opted-out requests)', async () => {
    const onUnauthorized = vi.fn();
    configureApiClient({ onUnauthorized });

    server.use(
      http.get('/api/protected', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Session expired.' } },
          { status: 401 },
        ),
      ),
    );

    await expect(apiRequest('/api/protected', { schema: z.unknown() })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    await expect(
      apiRequest('/api/protected', { schema: z.unknown(), skipUnauthorizedHandler: true }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('maps request timeout to typed ApiError with TIMEOUT code', async () => {
    configureApiClient({ timeoutMs: 40 });
    server.use(
      http.get('/api/slow', async () => {
        await delay(200);
        return HttpResponse.json({ success: true, data: { ok: true } });
      }),
    );

    await expect(
      apiRequest('/api/slow', { schema: z.object({ ok: z.boolean() }) }),
    ).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });

  it('rejects responses that violate the contract schema', async () => {
    server.use(
      http.get('/api/bad-shape', () => HttpResponse.json({ success: true, data: { wrong: true } })),
    );

    await expect(
      apiRequest('/api/bad-shape', { schema: z.object({ id: z.string() }) }),
    ).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
    });
  });

  it('handles network errors cleanly', async () => {
    server.use(http.get('/api/offline', () => HttpResponse.error()));
    await expect(apiRequest('/api/offline', { schema: z.unknown() })).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('respects external AbortSignal passthrough', async () => {
    const controller = new AbortController();
    server.use(
      http.get('/api/abortable', async () => {
        await delay(200);
        return HttpResponse.json({ success: true, data: { ok: true } });
      }),
    );

    const promise = apiRequest('/api/abortable', {
      schema: z.object({ ok: z.boolean() }),
      signal: controller.signal,
    });
    controller.abort();
    await expect(promise).rejects.toThrow();
  });

  it('persists sessionToken/csrfToken in sessionStorage, sends Bearer header when set, and wipes both on 401', async () => {
    let capturedAuth: string | null = null;
    server.use(
      http.get('/api/mobile-check', ({ request }) => {
        capturedAuth = request.headers.get('authorization');
        return HttpResponse.json({ success: true, data: { ok: true } });
      }),
    );

    setCsrfToken('mobile-csrf');
    setSessionToken('mobile-session-token');
    expect(window.sessionStorage.getItem('snl.csrfToken')).toBe('mobile-csrf');
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBe('mobile-session-token');

    await apiRequest('/api/mobile-check', { schema: z.object({ ok: z.boolean() }) });
    expect(capturedAuth).toBe('Bearer mobile-session-token');

    // Global 401 wipes persisted tokens so stale Bearer tokens are never reused
    const onUnauthorized = vi.fn();
    configureApiClient({ onUnauthorized });
    server.use(
      http.get('/api/mobile-expired', () =>
        HttpResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired.' } },
          { status: 401 },
        ),
      ),
    );
    await expect(apiRequest('/api/mobile-expired', { schema: z.unknown() })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('snl.csrfToken')).toBeNull();
    expect(window.sessionStorage.getItem('snl.sessionToken')).toBeNull();
  });
});
