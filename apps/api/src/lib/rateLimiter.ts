interface Bucket {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const buckets = new Map<string, Bucket>();

export function checkLoginRateLimit(
  key: string,
  nowMs = Date.now(),
): { allowed: boolean; retryAfterSec: number } {
  const current = buckets.get(key);
  if (!current || nowMs >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: nowMs + WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (current.count >= MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((current.resetAt - nowMs) / 1000),
    };
  }
  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function resetLoginRateLimit(key: string): void {
  buckets.delete(key);
}
