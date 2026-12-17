import {
  type ApiErrorCode,
  ApiErrorEnvelopeSchema,
  type PaginationMeta,
  createSuccessEnvelopeSchema,
} from '@sanolet/contracts';
import type { z } from 'zod';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: ApiErrorCode;
  public readonly fieldErrors?: Record<string, string[]>;

  constructor(params: {
    status: number;
    code: ApiErrorCode;
    message: string;
    fieldErrors?: Record<string, string[]>;
  }) {
    super(params.message);
    this.name = 'ApiError';
    this.status = params.status;
    this.code = params.code;
    this.fieldErrors = params.fieldErrors;
  }
}

interface ApiClientConfig {
  baseUrl: string;
  timeoutMs: number;
  onUnauthorized?: () => void;
}

const config: ApiClientConfig = {
  baseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '',
  timeoutMs: 15000,
  onUnauthorized: undefined,
};

let csrfToken: string | null = null;

export function setCsrfToken(nextToken: string | null): void {
  csrfToken = nextToken;
}

export function getCsrfToken(): string | null {
  return csrfToken;
}

export function configureApiClient(next: Partial<ApiClientConfig>): void {
  if (next.baseUrl !== undefined) config.baseUrl = next.baseUrl;
  if (next.timeoutMs !== undefined) config.timeoutMs = next.timeoutMs;
  if ('onUnauthorized' in next) config.onUnauthorized = next.onUnauthorized;
}

export interface ApiRequestOptions<TSchema extends z.ZodTypeAny> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  schema: TSchema;
  signal?: AbortSignal;
  skipUnauthorizedHandler?: boolean;
  timeoutMs?: number;
}

export interface ApiParsedResponse<TData> {
  data: TData;
  meta?: PaginationMeta;
}

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const origin =
    config.baseUrl ||
    (typeof window !== 'undefined' && window.location.origin !== 'null'
      ? window.location.origin
      : '');
  const base = path.startsWith('http') ? path : `${origin}${path}`;
  if (!query) return base;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export async function apiRequest<TSchema extends z.ZodTypeAny>(
  path: string,
  options: ApiRequestOptions<TSchema>,
): Promise<ApiParsedResponse<z.infer<TSchema>>> {
  const method = options.method ?? 'GET';
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? config.timeoutMs);

  const forwardAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      options.signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (csrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', forwardAbort);
    if (timedOut) {
      throw new ApiError({
        status: 408,
        code: 'TIMEOUT',
        message: 'The request timed out. Please try again.',
      });
    }
    if (options.signal?.aborted) {
      throw err;
    }
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
    });
  } finally {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', forwardAbort);
  }

  const rawJson: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsedError = ApiErrorEnvelopeSchema.safeParse(rawJson);
    const errorDetail = parsedError.success
      ? parsedError.data.error
      : {
          code: (response.status === 401
            ? 'UNAUTHORIZED'
            : response.status === 403
              ? 'FORBIDDEN'
              : 'INTERNAL_ERROR') as ApiErrorCode,
          message: `Request failed with status ${response.status}.`,
        };

    if (response.status === 401 && !options.skipUnauthorizedHandler) {
      config.onUnauthorized?.();
    }

    throw new ApiError({
      status: response.status,
      code: errorDetail.code,
      message: errorDetail.message,
      fieldErrors: errorDetail.fieldErrors,
    });
  }

  const envelopeSchema = createSuccessEnvelopeSchema(options.schema);
  const parsed = envelopeSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: 'INTERNAL_ERROR',
      message: 'The server returned an unexpected response format.',
    });
  }

  const envelope = parsed.data as unknown as {
    success: true;
    data: z.infer<TSchema>;
    meta?: PaginationMeta;
  };
  return {
    data: envelope.data,
    meta: envelope.meta,
  };
}
