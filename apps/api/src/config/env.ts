import { z } from 'zod';

const EnvSchema = z.object({
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DB_NAME: z.string().min(1).default('sanolet'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  ALLOWED_WEB_ORIGINS: z
    .string()
    .default(
      'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174,http://localhost:5174',
    ),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export interface AppEnv {
  mongodbUri: string;
  mongodbDbName: string;
  sessionSecret: string;
  allowedWebOrigins: string[];
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'none';
  nodeEnv: 'development' | 'test' | 'production';
}

export function parseEnv(raw: Record<string, string | undefined>): AppEnv {
  const parsed = EnvSchema.parse(raw);
  const origins = parsed.ALLOWED_WEB_ORIGINS.split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const cookieSecure =
    raw.COOKIE_SECURE !== undefined ? parsed.COOKIE_SECURE : parsed.NODE_ENV === 'production';

  if (parsed.COOKIE_SAME_SITE === 'none' && !cookieSecure) {
    throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true.');
  }

  return {
    mongodbUri: parsed.MONGODB_URI,
    mongodbDbName: parsed.MONGODB_DB_NAME,
    sessionSecret: parsed.SESSION_SECRET,
    allowedWebOrigins: origins,
    cookieSecure,
    cookieSameSite: parsed.COOKIE_SAME_SITE,
    nodeEnv: parsed.NODE_ENV,
  };
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
