import {
  type AuthSessionDto,
  AuthSessionDtoSchema,
  type ChangePasswordRequest,
  type LoginRequest,
} from '@sanolet/contracts';
import { z } from 'zod';
import {
  ApiError,
  apiRequest,
  clearAuthTokens,
  setCsrfToken,
  setSessionToken,
} from '@/shared/api/apiClient';

const MessageSchema = z.object({ message: z.string() });

export async function fetchMe(signal?: AbortSignal): Promise<AuthSessionDto> {
  try {
    const res = await apiRequest('/api/auth/me', {
      schema: AuthSessionDtoSchema,
      signal,
      skipUnauthorizedHandler: true,
    });
    setCsrfToken(res.data.csrfToken);
    return res.data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearAuthTokens();
    }
    throw err;
  }
}

export async function login(payload: LoginRequest): Promise<AuthSessionDto> {
  const res = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: payload,
    schema: AuthSessionDtoSchema,
    skipUnauthorizedHandler: true,
  });
  setCsrfToken(res.data.csrfToken);
  setSessionToken(res.data.sessionToken ?? null);
  return res.data;
}

export async function logout(): Promise<{ message: string }> {
  try {
    const res = await apiRequest('/api/auth/logout', {
      method: 'POST',
      schema: MessageSchema,
      skipUnauthorizedHandler: true,
    });
    return res.data;
  } finally {
    clearAuthTokens();
  }
}

export async function changePassword(payload: ChangePasswordRequest): Promise<{ message: string }> {
  const res = await apiRequest('/api/auth/change-password', {
    method: 'POST',
    body: payload,
    schema: MessageSchema,
  });
  return res.data;
}
