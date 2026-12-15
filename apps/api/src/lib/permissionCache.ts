interface CacheEntry {
  permissions: string[];
  expiresAt: number;
}

const DEFAULT_TTL_MS = 15_000;
const rolePermissionCache = new Map<string, CacheEntry>();

export function getCachedRolePermissions(roleId: string, nowMs = Date.now()): string[] | null {
  const entry = rolePermissionCache.get(roleId);
  if (!entry) return null;
  if (nowMs >= entry.expiresAt) {
    rolePermissionCache.delete(roleId);
    return null;
  }
  return entry.permissions;
}

export function setCachedRolePermissions(
  roleId: string,
  permissions: readonly string[],
  ttlMs = DEFAULT_TTL_MS,
  nowMs = Date.now(),
): void {
  rolePermissionCache.set(roleId, {
    permissions: [...permissions],
    expiresAt: nowMs + ttlMs,
  });
}

export function invalidatePermissionCache(roleId?: string): void {
  if (roleId) {
    rolePermissionCache.delete(roleId);
  } else {
    rolePermissionCache.clear();
  }
}
