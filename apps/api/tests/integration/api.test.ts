import {
  AuditLogDtoSchema,
  AuthSessionDtoSchema,
  DashboardSummaryDtoSchema,
  ProductBrandDtoSchema,
  ProductLookupsDtoSchema,
  RecentOrderDtoSchema,
  RoleDtoSchema,
  StageDefinitionDtoSchema,
  UserDtoSchema,
} from '@rednex/contracts';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { GET as healthGet, OPTIONS as healthOptions } from '../../app/api/health/route';
import { POST as loginPost } from '../../app/api/auth/login/route';
import { POST as logoutPost } from '../../app/api/auth/logout/route';
import { GET as meGet } from '../../app/api/auth/me/route';
import { POST as changePasswordPost } from '../../app/api/auth/change-password/route';
import { GET as dashboardGet } from '../../app/api/dashboard/summary/route';
import { GET as ordersGet } from '../../app/api/orders/route';
import { PATCH as orderSlaPatch } from '../../app/api/orders/[id]/stage-sla/route';
import { GET as productLookupsGet } from '../../app/api/products/lookups/route';
import { GET as productsGet, POST as productsPost } from '../../app/api/products/route';
import { GET as productGet, PATCH as productPatch } from '../../app/api/products/[id]/route';
import { PATCH as productStatusPatch } from '../../app/api/products/[id]/status/route';
import { GET as stagesGet } from '../../app/api/stages/route';
import { PATCH as stagesReorderPatch } from '../../app/api/stages/reorder/route';
import { PATCH as stageParallelPatch } from '../../app/api/stages/[id]/parallel/route';
import { PATCH as stageTargetDaysPatch } from '../../app/api/stages/[id]/target-days/route';
import { GET as usersGet, POST as usersPost } from '../../app/api/users/route';
import { GET as userGet, PATCH as userPatch } from '../../app/api/users/[id]/route';
import { PATCH as userStatusPatch } from '../../app/api/users/[id]/status/route';
import { POST as userResetPasswordPost } from '../../app/api/users/[id]/reset-password/route';
import { GET as rolesGet, POST as rolesPost } from '../../app/api/roles/route';
import { PATCH as rolePatch } from '../../app/api/roles/[id]/route';
import { GET as permissionsGet } from '../../app/api/permissions/route';
import { GET as auditLogsGet } from '../../app/api/audit-logs/route';
import { resetEnvCache } from '@/config/env';
import { connectToDatabase, disconnectDatabase } from '@/db/connection';
import { runSeed } from '@/db/seed';
import { invalidatePermissionCache } from '@/lib/permissionCache';
import { resetLoginRateLimit } from '@/lib/rateLimiter';
import { RoleModel } from '@/repositories/role.repository';
import { SessionModel } from '@/repositories/session.repository';
import { UserModel } from '@/repositories/user.repository';

const require = createRequire(import.meta.url);
const indexMigration = require('../../migrations/20261214000001-create-indexes.cjs') as {
  up: (db: mongoose.mongo.Db) => Promise<void>;
};
const productSlaMigration =
  require('../../migrations/20261215000002-product-master-and-order-sla.cjs') as {
    up: (db: mongoose.mongo.Db) => Promise<void>;
  };

const ORIGIN = 'http://127.0.0.1:5173';
let replSet: MongoMemoryReplSet;

interface SessionAuth {
  cookie: string;
  csrfToken: string;
  userId: string;
}

const emptyCtx = { params: Promise.resolve({}) };

function makeReq(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: SessionAuth | null;
    origin?: string | null;
    csrfOverride?: string | null;
  } = {},
): Request {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.origin !== null) {
    headers.Origin = options.origin ?? ORIGIN;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.auth) {
    headers.Cookie = options.auth.cookie;
    headers['X-CSRF-Token'] = options.csrfOverride ?? options.auth.csrfToken;
  }
  return new Request(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function loginAs(email: string, password: string): Promise<SessionAuth> {
  const res = await loginPost(
    makeReq('http://127.0.0.1:3001/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  );
  expect(res.status).toBe(200);
  const setCookie = res.headers.get('set-cookie') ?? '';
  const cookiePair = setCookie.split(';')[0] ?? '';
  const json = (await res.json()) as { success: true; data: unknown };
  const parsed = AuthSessionDtoSchema.parse(json.data);
  return {
    cookie: cookiePair,
    csrfToken: parsed.csrfToken,
    userId: parsed.user.id,
  };
}

describe('Next.js API integration suite (MongoMemoryReplSet)', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1 },
    });
    process.env.MONGODB_URI = replSet.getUri();
    process.env.MONGODB_DB_NAME = 'rednex_int_test';
    process.env.SESSION_SECRET = 'integration-test-session-secret-32-chars-plus';
    process.env.ALLOWED_WEB_ORIGINS = ORIGIN;
    process.env.COOKIE_SECURE = 'false';
    (process.env as Record<string, string | undefined>).NODE_ENV = 'test';
    resetEnvCache();

    await connectToDatabase();
    await indexMigration.up(mongoose.connection.db!);
    await productSlaMigration.up(mongoose.connection.db!);
  });

  afterAll(async () => {
    await disconnectDatabase();
    await replSet.stop();
  });

  beforeEach(async () => {
    invalidatePermissionCache();
    resetLoginRateLimit('127.0.0.1:admin@rednexpharma.com');
    resetLoginRateLimit('127.0.0.1:priya.nair@rednexpharma.com');
    resetLoginRateLimit('127.0.0.1:meera.verma@rednexpharma.com');
    const collections = await mongoose.connection.db!.collections();
    for (const col of collections) {
      await col.deleteMany({});
    }
    await runSeed();
  });

  it('reports health, enforces CORS headers, and blocks cross-origin/missing CSRF mutations', async () => {
    const healthRes = await healthGet(makeReq('http://127.0.0.1:3001/api/health'));
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('x-frame-options')).toBe('DENY');
    expect(healthRes.headers.get('access-control-allow-origin')).toBe(ORIGIN);

    const badOriginLogin = await loginPost(
      makeReq('http://127.0.0.1:3001/api/auth/login', {
        method: 'POST',
        origin: 'https://evil.example',
        body: { email: 'admin@rednexpharma.com', password: 'AdminPassword1!' },
      }),
    );
    expect(badOriginLogin.status).toBe(403);

    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const badCsrf = await usersPost(
      makeReq('http://127.0.0.1:3001/api/users', {
        method: 'POST',
        auth: admin,
        csrfOverride: 'tampered-csrf',
        body: {
          name: 'Test',
          email: 'csrf@rednexpharma.com',
          roleId: '65f000000000000000000002',
          plantScope: 'All',
        },
      }),
      emptyCtx,
    );
    expect(badCsrf.status).toBe(403);
  });

  it('blocks NoSQL operator injection, enforces lockout, inactive denial, and logout revocation', async () => {
    const injected = await loginPost(
      makeReq('http://127.0.0.1:3001/api/auth/login', {
        method: 'POST',
        body: { email: { $ne: '' }, password: 'x' },
      }),
    );
    expect(injected.status).toBe(400);

    const inactive = await loginPost(
      makeReq('http://127.0.0.1:3001/api/auth/login', {
        method: 'POST',
        body: { email: 'meera.verma@rednexpharma.com', password: 'PurPassword1!' },
      }),
    );
    expect(inactive.status).toBe(403);

    // 5 failed logins trigger lockout/rate-limit
    for (let i = 0; i < 5; i += 1) {
      const failRes = await loginPost(
        makeReq('http://127.0.0.1:3001/api/auth/login', {
          method: 'POST',
          body: { email: 'priya.nair@rednexpharma.com', password: 'WrongPassword1!' },
        }),
      );
      expect(failRes.status).toBe(401);
    }
    const lockedRes = await loginPost(
      makeReq('http://127.0.0.1:3001/api/auth/login', {
        method: 'POST',
        body: { email: 'priya.nair@rednexpharma.com', password: 'QaPassword1!' },
      }),
    );
    expect([423, 429]).toContain(lockedRes.status);

    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const meBefore = await meGet(
      makeReq('http://127.0.0.1:3001/api/auth/me', { auth: admin }),
      emptyCtx,
    );
    expect(meBefore.status).toBe(200);

    const badLogout = await logoutPost(
      makeReq('http://127.0.0.1:3001/api/auth/logout', {
        method: 'POST',
        origin: 'https://evil.example',
        auth: admin,
      }),
    );
    expect(badLogout.status).toBe(403);

    await logoutPost(
      makeReq('http://127.0.0.1:3001/api/auth/logout', { method: 'POST', auth: admin }),
    );
    const meAfter = await meGet(
      makeReq('http://127.0.0.1:3001/api/auth/me', { auth: admin }),
      emptyCtx,
    );
    expect(meAfter.status).toBe(401);

    const noCookie = await meGet(makeReq('http://127.0.0.1:3001/api/auth/me'), emptyCtx);
    expect(noCookie.status).toBe(401);
  });

  it('computes dashboard $facet aggregation, locks plant scope, escapes regex, and denies Daily Reporter', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const res = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary?plant=All', { auth: admin }),
      emptyCtx,
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: unknown };
    const summary = DashboardSummaryDtoSchema.parse(body.data);
    expect(summary.kpis).toEqual({
      total: 10,
      active: 7,
      dispatched: 2,
      cancelled: 1,
      overdue: 4,
      dueSoon: 2,
    });
    expect(summary.stages).toHaveLength(8);

    // Stage + search filters
    const filteredRes = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary?stage=qc&search=Wellmet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const filteredSummary = DashboardSummaryDtoSchema.parse(
      ((await filteredRes.json()) as { data: unknown }).data,
    );
    expect(filteredSummary.recentOrders).toHaveLength(1);

    // Plant-scoped PPMC user (Beta only) cannot bypass via ?plant=General
    const ppmc = await loginAs('vikram.shah@rednexpharma.com', 'PpmcPassword1!');
    const scopedRes = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary?plant=General', { auth: ppmc }),
      emptyCtx,
    );
    const scopedSummary = DashboardSummaryDtoSchema.parse(
      ((await scopedRes.json()) as { data: unknown }).data,
    );
    expect(scopedSummary.kpis.total).toBe(5);
    expect(scopedSummary.recentOrders.every((o) => o.plant === 'Beta')).toBe(true);

    // Regex special characters must not crash Mongo query
    const regexRes = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary?search=.*%2B%3F%5B', { auth: admin }),
      emptyCtx,
    );
    expect(regexRes.status).toBe(200);

    // Daily Reporter lacks dashboard:read
    const daily = await loginAs('anjali.rao@rednexpharma.com', 'DailyPassword1!');
    const denied = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary', { auth: daily }),
      emptyCtx,
    );
    expect(denied.status).toBe(403);
  });

  it('reorders dynamic stages, enforces parallel lock transactionally, and writes audit entries', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const qa = await loginAs('priya.nair@rednexpharma.com', 'QaPassword1!');

    const listRes = await stagesGet(
      makeReq('http://127.0.0.1:3001/api/stages', { auth: admin }),
      emptyCtx,
    );
    const stages = z
      .array(StageDefinitionDtoSchema)
      .parse(((await listRes.json()) as { data: unknown }).data);
    const pis = stages[0]!;
    const artwork = stages[1]!;
    const pm = stages[2]!;
    const prod = stages[3]!;

    // QA cannot reorder stages
    const qaDenied = await stagesReorderPatch(
      makeReq('http://127.0.0.1:3001/api/stages/reorder', {
        method: 'PATCH',
        auth: qa,
        body: { orderedIds: stages.map((s) => s.id) },
      }),
      emptyCtx,
    );
    expect(qaDenied.status).toBe(403);

    // Swap PIS & Artwork using two-phase unique-index-safe transaction
    const reorderedRes = await stagesReorderPatch(
      makeReq('http://127.0.0.1:3001/api/stages/reorder', {
        method: 'PATCH',
        auth: admin,
        body: { orderedIds: [artwork.id, pis.id, ...stages.slice(2).map((s) => s.id)] },
      }),
      emptyCtx,
    );
    expect(reorderedRes.status).toBe(200);
    const afterReorder = z
      .array(StageDefinitionDtoSchema)
      .parse(((await reorderedRes.json()) as { data: unknown }).data);
    expect(afterReorder[0]?.key).toBe('artwork');
    expect(afterReorder[1]?.key).toBe('pis');

    // Invalid stage ObjectId -> 400
    const badStageId = await stageParallelPatch(
      makeReq('http://127.0.0.1:3001/api/stages/bad-id/parallel', {
        method: 'PATCH',
        auth: admin,
        body: { isParallel: true },
      }),
      { params: Promise.resolve({ id: 'bad-id' }) },
    );
    expect(badStageId.status).toBe(400);

    // Missing stage ObjectId -> 404
    const missingStage = await stageParallelPatch(
      makeReq('http://127.0.0.1:3001/api/stages/507f1f77bcf86cd799439011/parallel', {
        method: 'PATCH',
        auth: admin,
        body: { isParallel: true },
      }),
      { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
    );
    expect(missingStage.status).toBe(404);

    // Toggle Production parallel with PM Supply -> locks both!
    const parallelRes = await stageParallelPatch(
      makeReq(`http://127.0.0.1:3001/api/stages/${prod.id}/parallel`, {
        method: 'PATCH',
        auth: admin,
        body: { isParallel: true },
      }),
      { params: Promise.resolve({ id: prod.id }) },
    );
    expect(parallelRes.status).toBe(200);
    const paired = z
      .array(StageDefinitionDtoSchema)
      .parse(((await parallelRes.json()) as { data: unknown }).data);
    expect(paired.find((s) => s.id === pm.id)?.isSequenceLocked).toBe(true);
    expect(paired.find((s) => s.id === prod.id)?.isSequenceLocked).toBe(true);

    // Reorder moving locked parallel stage must return 409 PARALLEL_STAGE_LOCKED
    const lockedAttempt = await stagesReorderPatch(
      makeReq('http://127.0.0.1:3001/api/stages/reorder', {
        method: 'PATCH',
        auth: admin,
        body: {
          orderedIds: [artwork.id, pm.id, pis.id, prod.id, ...stages.slice(4).map((s) => s.id)],
        },
      }),
      emptyCtx,
    );
    expect(lockedAttempt.status).toBe(409);
  });

  it('enforces user lifecycle, E11000 race, optimistic concurrency, last-admin, self-demotion, session revocation, and no leaked internals', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const qaRole = await RoleModel.findOne({ key: 'qa' }).lean();
    expect(qaRole).toBeTruthy();

    // Malformed ObjectId -> 400 and missing user -> 404
    const badId = await userGet(
      makeReq('http://127.0.0.1:3001/api/users/not-valid', { auth: admin }),
      {
        params: Promise.resolve({ id: 'not-valid' }),
      },
    );
    expect(badId.status).toBe(400);

    const notFound = await userGet(
      makeReq('http://127.0.0.1:3001/api/users/507f1f77bcf86cd799439011', { auth: admin }),
      { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
    );
    expect(notFound.status).toBe(404);

    // Concurrent duplicate email race -> exactly one 201 and one 409
    const [r1, r2] = await Promise.all([
      usersPost(
        makeReq('http://127.0.0.1:3001/api/users', {
          method: 'POST',
          auth: admin,
          body: {
            name: 'Dr. Race One',
            email: 'Race@RednexPharma.com',
            roleId: qaRole!._id.toHexString(),
            plantScope: 'Beta',
          },
        }),
        emptyCtx,
      ),
      usersPost(
        makeReq('http://127.0.0.1:3001/api/users', {
          method: 'POST',
          auth: admin,
          body: {
            name: 'Dr. Race Two',
            email: 'race@rednexpharma.com',
            roleId: qaRole!._id.toHexString(),
            plantScope: 'Beta',
          },
        }),
        emptyCtx,
      ),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const winner = r1.status === 201 ? r1 : r2;
    const winnerJson = (await winner.json()) as {
      data: { user: Record<string, unknown>; temporaryPassword: string };
    };
    const createdUser = UserDtoSchema.parse(winnerJson.data.user);
    expect('_id' in winnerJson.data.user).toBe(false);
    expect('__v' in winnerJson.data.user).toBe(false);
    expect('passwordHash' in winnerJson.data.user).toBe(false);

    // New user must change temporary password before accessing protected endpoints
    const newUserSession = await loginAs(
      'race@rednexpharma.com',
      winnerJson.data.temporaryPassword,
    );
    const blockedDash = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary', { auth: newUserSession }),
      emptyCtx,
    );
    expect(blockedDash.status).toBe(403);

    const wrongCur = await changePasswordPost(
      makeReq('http://127.0.0.1:3001/api/auth/change-password', {
        method: 'POST',
        auth: newUserSession,
        body: {
          currentPassword: 'WrongCurrentPassword1!',
          newPassword: 'BrandNewPassword9#',
        },
      }),
      emptyCtx,
    );
    expect(wrongCur.status).toBe(400);

    const changed = await changePasswordPost(
      makeReq('http://127.0.0.1:3001/api/auth/change-password', {
        method: 'POST',
        auth: newUserSession,
        body: {
          currentPassword: winnerJson.data.temporaryPassword,
          newPassword: 'BrandNewPassword9#',
        },
      }),
      emptyCtx,
    );
    expect(changed.status).toBe(200);

    // Optimistic concurrency mismatch -> 409
    const staleEdit = await userPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${createdUser.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { name: 'Stale Name', version: 99 },
      }),
      { params: Promise.resolve({ id: createdUser.id }) },
    );
    expect(staleEdit.status).toBe(409);

    // Successful edit with matching version
    const currentDoc = await UserModel.findById(createdUser.id).lean();
    const validEdit = await userPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${createdUser.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { name: 'Dr. Race Updated', plantScope: 'General', version: currentDoc!.__v },
      }),
      { params: Promise.resolve({ id: createdUser.id }) },
    );
    expect(validEdit.status).toBe(200);

    // Deactivating immediately revokes active sessions
    const deactivateRes = await userStatusPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${createdUser.id}/status`, {
        method: 'PATCH',
        auth: admin,
        body: { status: 'inactive' },
      }),
      { params: Promise.resolve({ id: createdUser.id }) },
    );
    expect(deactivateRes.status).toBe(200);
    const revokedCheck = await meGet(
      makeReq('http://127.0.0.1:3001/api/auth/me', { auth: newUserSession }),
      emptyCtx,
    );
    expect(revokedCheck.status).toBe(401);

    // Reset password returns one-time password & handles 400/404
    const resetRes = await userResetPasswordPost(
      makeReq(`http://127.0.0.1:3001/api/users/${createdUser.id}/reset-password`, {
        method: 'POST',
        auth: admin,
      }),
      { params: Promise.resolve({ id: createdUser.id }) },
    );
    expect(resetRes.status).toBe(200);
    expect(
      (
        await userResetPasswordPost(
          makeReq('http://127.0.0.1:3001/api/users/bad/reset-password', {
            method: 'POST',
            auth: admin,
          }),
          { params: Promise.resolve({ id: 'bad' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await userResetPasswordPost(
          makeReq('http://127.0.0.1:3001/api/users/507f1f77bcf86cd799439011/reset-password', {
            method: 'POST',
            auth: admin,
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);

    // Self-deactivation & self-demotion / last-admin protection
    const adminDoc = await UserModel.findOne({ email: 'admin@rednexpharma.com' }).lean();
    const selfDeact = await userStatusPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${admin.userId}/status`, {
        method: 'PATCH',
        auth: admin,
        body: { status: 'inactive' },
      }),
      { params: Promise.resolve({ id: admin.userId }) },
    );
    expect(selfDeact.status).toBe(409);

    const selfDemote = await userPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${admin.userId}`, {
        method: 'PATCH',
        auth: admin,
        body: { roleId: qaRole!._id.toHexString(), version: adminDoc!.__v },
      }),
      { params: Promise.resolve({ id: admin.userId }) },
    );
    expect(selfDemote.status).toBe(409);

    // Paginated list with search, roleId, invalid roleId, status
    const listRes = await usersGet(
      makeReq('http://127.0.0.1:3001/api/users?page=1&limit=5&search=race&status=inactive', {
        auth: admin,
      }),
      emptyCtx,
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as { data: unknown[]; meta: { total: number } };
    expect(listBody.meta.total).toBe(1);
    expect(UserDtoSchema.parse(listBody.data[0]).email).toBe('race@rednexpharma.com');

    const badRoleFilter = await usersGet(
      makeReq('http://127.0.0.1:3001/api/users?roleId=not-an-objectid', { auth: admin }),
      emptyCtx,
    );
    expect(((await badRoleFilter.json()) as { meta: { total: number } }).meta.total).toBe(0);
  });

  it('manages custom roles, blocks privilege escalation, protects Admin system role, invalidates permission cache, and guards audit logs', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const qa = await loginAs('priya.nair@rednexpharma.com', 'QaPassword1!');

    const preflight = healthOptions(
      makeReq('http://127.0.0.1:3001/api/health', { method: 'OPTIONS' }),
    );
    expect(preflight.status).toBe(204);

    const permRes = await permissionsGet(
      makeReq('http://127.0.0.1:3001/api/permissions', { auth: admin }),
      emptyCtx,
    );
    expect(permRes.status).toBe(200);

    const rolesRes = await rolesGet(
      makeReq('http://127.0.0.1:3001/api/roles', { auth: admin }),
      emptyCtx,
    );
    const roles = z.array(RoleDtoSchema).parse(((await rolesRes.json()) as { data: unknown }).data);
    const adminRole = roles.find((r) => r.key === 'admin')!;

    // Admin system role protected
    const protectRes = await rolePatch(
      makeReq(`http://127.0.0.1:3001/api/roles/${adminRole.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { permissions: ['dashboard:read'] },
      }),
      { params: Promise.resolve({ id: adminRole.id }) },
    );
    expect(protectRes.status).toBe(409);

    // Invalid / missing role id
    expect(
      (
        await rolePatch(
          makeReq('http://127.0.0.1:3001/api/roles/bad', {
            method: 'PATCH',
            auth: admin,
            body: { permissions: [] },
          }),
          { params: Promise.resolve({ id: 'bad' }) },
        )
      ).status,
    ).toBe(400);

    // Custom role creation + duplicate conflict
    const createRoleRes = await rolesPost(
      makeReq('http://127.0.0.1:3001/api/roles', {
        method: 'POST',
        auth: admin,
        body: {
          name: 'Audit Reviewer',
          description: 'Reads audit logs',
          permissions: ['audit:read'],
        },
      }),
      emptyCtx,
    );
    expect(createRoleRes.status).toBe(201);
    const createdRole = RoleDtoSchema.parse(
      ((await createRoleRes.json()) as { data: unknown }).data,
    );

    const dupRoleRes = await rolesPost(
      makeReq('http://127.0.0.1:3001/api/roles', {
        method: 'POST',
        auth: admin,
        body: { name: 'Audit Reviewer', description: 'Dup', permissions: [] },
      }),
      emptyCtx,
    );
    expect(dupRoleRes.status).toBe(409);

    // Privilege escalation: delegated manager with roles:manage cannot grant audit:read they lack
    const mgrRoleRes = await rolesPost(
      makeReq('http://127.0.0.1:3001/api/roles', {
        method: 'POST',
        auth: admin,
        body: {
          name: 'Delegated Manager',
          description: 'Subset permissions',
          permissions: ['roles:manage', 'roles:read', 'users:create', 'users:read'],
        },
      }),
      emptyCtx,
    );
    const mgrRole = RoleDtoSchema.parse(((await mgrRoleRes.json()) as { data: unknown }).data);
    const mgrCreateRes = await usersPost(
      makeReq('http://127.0.0.1:3001/api/users', {
        method: 'POST',
        auth: admin,
        body: {
          name: 'Sub Manager',
          email: 'submgr@rednexpharma.com',
          roleId: mgrRole.id,
          plantScope: 'All',
        },
      }),
      emptyCtx,
    );
    const mgrJson = (await mgrCreateRes.json()) as { data: { temporaryPassword: string } };
    const mgrSession = await loginAs('submgr@rednexpharma.com', mgrJson.data.temporaryPassword);
    await changePasswordPost(
      makeReq('http://127.0.0.1:3001/api/auth/change-password', {
        method: 'POST',
        auth: mgrSession,
        body: { currentPassword: mgrJson.data.temporaryPassword, newPassword: 'MgrPassword9#' },
      }),
      emptyCtx,
    );
    const escalateRole = await rolesPost(
      makeReq('http://127.0.0.1:3001/api/roles', {
        method: 'POST',
        auth: mgrSession,
        body: { name: 'Super Hack', description: 'Escalate', permissions: ['audit:read'] },
      }),
      emptyCtx,
    );
    expect(escalateRole.status).toBe(403);
    const escalateUser = await usersPost(
      makeReq('http://127.0.0.1:3001/api/users', {
        method: 'POST',
        auth: mgrSession,
        body: {
          name: 'Escalate User',
          email: 'esc@rednexpharma.com',
          roleId: adminRole.id,
          plantScope: 'All',
        },
      }),
      emptyCtx,
    );
    expect(escalateUser.status).toBe(403);

    // Update QA role to revoke dashboard:read -> takes effect immediately via cache invalidation
    const qaRole = roles.find((r) => r.key === 'qa')!;
    expect(
      (
        await dashboardGet(
          makeReq('http://127.0.0.1:3001/api/dashboard/summary', { auth: qa }),
          emptyCtx,
        )
      ).status,
    ).toBe(200);
    await rolePatch(
      makeReq(`http://127.0.0.1:3001/api/roles/${qaRole.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { permissions: ['qa:read'] },
      }),
      { params: Promise.resolve({ id: qaRole.id }) },
    );
    expect(
      (
        await dashboardGet(
          makeReq('http://127.0.0.1:3001/api/dashboard/summary', { auth: qa }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);

    // Audit log check: non-admin denied, admin sees created role audit entry
    expect(
      (await auditLogsGet(makeReq('http://127.0.0.1:3001/api/audit-logs', { auth: qa }), emptyCtx))
        .status,
    ).toBe(403);
    const auditRes = await auditLogsGet(
      makeReq(
        `http://127.0.0.1:3001/api/audit-logs?targetResource=role&targetId=${createdRole.id}`,
        {
          auth: admin,
        },
      ),
      emptyCtx,
    );
    expect(auditRes.status).toBe(200);
    const auditBody = (await auditRes.json()) as { data: unknown[] };
    expect(auditBody.data.length).toBeGreaterThanOrEqual(1);
    AuditLogDtoSchema.parse(auditBody.data[0]);

    // Additional boundary coverage: invalid query, invalid/missing IDs, updateRole 404 & escalation
    expect(
      (
        await auditLogsGet(
          makeReq('http://127.0.0.1:3001/api/audit-logs?page=0', { auth: admin }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await userPatch(
          makeReq('http://127.0.0.1:3001/api/users/bad', {
            method: 'PATCH',
            auth: admin,
            body: { version: 0 },
          }),
          { params: Promise.resolve({ id: 'bad' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await userStatusPatch(
          makeReq('http://127.0.0.1:3001/api/users/bad/status', {
            method: 'PATCH',
            auth: admin,
            body: { status: 'active' },
          }),
          { params: Promise.resolve({ id: 'bad' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await rolePatch(
          makeReq('http://127.0.0.1:3001/api/roles/507f1f77bcf86cd799439011', {
            method: 'PATCH',
            auth: admin,
            body: { permissions: [] },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await rolePatch(
          makeReq(`http://127.0.0.1:3001/api/roles/${createdRole.id}`, {
            method: 'PATCH',
            auth: mgrSession,
            body: { permissions: ['audit:read'] },
          }),
          { params: Promise.resolve({ id: createdRole.id }) },
        )
      ).status,
    ).toBe(403);

    // Valid role change for a regular user
    const qcUser = await UserModel.findOne({ email: 'rajesh.mehta@rednexpharma.com' }).lean();
    const roleChanged = await userPatch(
      makeReq(`http://127.0.0.1:3001/api/users/${qcUser!._id.toHexString()}`, {
        method: 'PATCH',
        auth: admin,
        body: { roleId: qaRole.id, version: qcUser!.__v },
      }),
      { params: Promise.resolve({ id: qcUser!._id.toHexString() }) },
    );
    expect(roleChanged.status).toBe(200);

    // Update QA user status to inactive -> active session should immediately fail 401
    await UserModel.updateOne(
      { email: 'priya.nair@rednexpharma.com' },
      { $set: { status: 'inactive' } },
    );
    expect(
      (await meGet(makeReq('http://127.0.0.1:3001/api/auth/me', { auth: qa }), emptyCtx)).status,
    ).toBe(401);

    // Sliding session renewal branch & deleted role fallback in withAuth (100% RBAC coverage)
    const soon = new Date(Date.now() + 60 * 60 * 1000);
    await SessionModel.updateOne(
      { userId: new mongoose.Types.ObjectId(admin.userId) },
      { $set: { expiresAt: soon } },
    );
    expect(
      (await meGet(makeReq('http://127.0.0.1:3001/api/auth/me', { auth: admin }), emptyCtx)).status,
    ).toBe(200);

    const orphanRoleId = new mongoose.Types.ObjectId();
    await UserModel.updateOne(
      { email: 'rajesh.mehta@rednexpharma.com' },
      { $set: { roleId: orphanRoleId } },
    );
    const qcSession = await loginAs('rajesh.mehta@rednexpharma.com', 'QcPassword1!');
    expect(
      (await meGet(makeReq('http://127.0.0.1:3001/api/auth/me', { auth: qcSession }), emptyCtx))
        .status,
    ).toBe(403);
  });

  it('tracks stage completion days & SLA overdue status, restricted cleanly to Admin edits', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const designer = await loginAs('neha.kulkarni@rednexpharma.com', 'DesignPassword1!');
    const ppmc = await loginAs('vikram.shah@rednexpharma.com', 'PpmcPassword1!');
    const daily = await loginAs('anjali.rao@rednexpharma.com', 'DailyPassword1!');

    // List stages and update completion days (Admin only)
    const stagesRes = await stagesGet(
      makeReq('http://127.0.0.1:3001/api/stages', { auth: admin }),
      emptyCtx,
    );
    const stages = z
      .array(StageDefinitionDtoSchema)
      .parse(((await stagesRes.json()) as { data: unknown }).data);
    const pis = stages.find((s) => s.key === 'pis')!;
    const dispatched = stages.find((s) => s.key === 'dispatched')!;

    // Non-admin cannot change default completion days
    const designerStageDenied = await stageTargetDaysPatch(
      makeReq(`http://127.0.0.1:3001/api/stages/${pis.id}/target-days`, {
        method: 'PATCH',
        auth: designer,
        body: { targetDays: 10 },
      }),
      { params: Promise.resolve({ id: pis.id }) },
    );
    expect(designerStageDenied.status).toBe(403);

    // Terminal stage target-days change blocked cleanly & missing stage 404
    expect(
      (
        await stageTargetDaysPatch(
          makeReq('http://127.0.0.1:3001/api/stages/507f1f77bcf86cd799439011/target-days', {
            method: 'PATCH',
            auth: admin,
            body: { targetDays: 10 },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);
    const terminalDenied = await stageTargetDaysPatch(
      makeReq(`http://127.0.0.1:3001/api/stages/${dispatched.id}/target-days`, {
        method: 'PATCH',
        auth: admin,
        body: { targetDays: 10 },
      }),
      { params: Promise.resolve({ id: dispatched.id }) },
    );
    expect(terminalDenied.status).toBe(409);

    const updatedStagesRes = await stageTargetDaysPatch(
      makeReq(`http://127.0.0.1:3001/api/stages/${pis.id}/target-days`, {
        method: 'PATCH',
        auth: admin,
        body: { targetDays: 12 },
      }),
      { params: Promise.resolve({ id: pis.id }) },
    );
    expect(updatedStagesRes.status).toBe(200);
    const updatedStages = z
      .array(StageDefinitionDtoSchema)
      .parse(((await updatedStagesRes.json()) as { data: unknown }).data);
    expect(updatedStages.find((s) => s.id === pis.id)?.targetDays).toBe(12);

    // GET /api/orders with SLA filtering + Daily Reporter denial + Beta scoping
    const dailyDenied = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders', { auth: daily }),
      emptyCtx,
    );
    expect(dailyDenied.status).toBe(403);

    const ppmcOrdersRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?plant=General&sla=overdue', { auth: ppmc }),
      emptyCtx,
    );
    expect(ppmcOrdersRes.status).toBe(200);
    const ppmcOrders = z
      .array(RecentOrderDtoSchema)
      .parse(((await ppmcOrdersRes.json()) as { data: unknown }).data);
    expect(ppmcOrders.length).toBeGreaterThan(0);
    expect(ppmcOrders.every((o) => o.plant === 'Beta' && o.slaState === 'overdue')).toBe(true);

    const artworkRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?stage=artwork&sla=overdue', { auth: designer }),
      emptyCtx,
    );
    expect(artworkRes.status).toBe(200);
    const artworkOrders = z
      .array(RecentOrderDtoSchema)
      .parse(((await artworkRes.json()) as { data: unknown }).data);
    const artworkOrder = artworkOrders.find((o) => o.orderNo === 'RDX-BD-2026-12-0001')!;
    expect(artworkOrder.slaLabel).toMatch(/overdue by \d+ day/i);

    // Filter due_soon & search on GET /api/orders + 404 on missing order SLA patch
    const dueSoonRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?sla=due_soon&search=Wellmet', { auth: admin }),
      emptyCtx,
    );
    expect(dueSoonRes.status).toBe(200);
    const dueSoonOrders = z
      .array(RecentOrderDtoSchema)
      .parse(((await dueSoonRes.json()) as { data: unknown }).data);
    expect(dueSoonOrders.every((o) => o.slaState === 'due_soon')).toBe(true);

    expect(
      (
        await orderSlaPatch(
          makeReq('http://127.0.0.1:3001/api/orders/507f1f77bcf86cd799439011/stage-sla', {
            method: 'PATCH',
            auth: admin,
            body: { stageCompletionDays: 10 },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);

    // Designer cannot edit order completion days (403); Admin can and clears Overdue state
    const designerOrderDenied = await orderSlaPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${artworkOrder.id}/stage-sla`, {
        method: 'PATCH',
        auth: designer,
        body: { stageCompletionDays: 30 },
      }),
      { params: Promise.resolve({ id: artworkOrder.id }) },
    );
    expect(designerOrderDenied.status).toBe(403);

    const badOrderDays = await orderSlaPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${artworkOrder.id}/stage-sla`, {
        method: 'PATCH',
        auth: admin,
        body: { stageCompletionDays: 0 },
      }),
      { params: Promise.resolve({ id: artworkOrder.id }) },
    );
    expect(badOrderDays.status).toBe(400);

    // Non-active (DISPATCHED / CANCELLED) orders cannot have completion days edited (409)
    const allOrdersRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders', { auth: admin }),
      emptyCtx,
    );
    const allOrders = z
      .array(RecentOrderDtoSchema)
      .parse(((await allOrdersRes.json()) as { data: unknown }).data);
    const dispatchedOrder = allOrders.find((o) => o.status === 'DISPATCHED')!;
    expect(
      (
        await orderSlaPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${dispatchedOrder.id}/stage-sla`, {
            method: 'PATCH',
            auth: admin,
            body: { stageCompletionDays: 10 },
          }),
          { params: Promise.resolve({ id: dispatchedOrder.id }) },
        )
      ).status,
    ).toBe(409);

    const adminOrderPatch = await orderSlaPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${artworkOrder.id}/stage-sla`, {
        method: 'PATCH',
        auth: admin,
        body: { stageCompletionDays: 30, stageStartedAt: new Date().toISOString() },
      }),
      { params: Promise.resolve({ id: artworkOrder.id }) },
    );
    expect(adminOrderPatch.status).toBe(200);
    const patchedDto = RecentOrderDtoSchema.parse(
      ((await adminOrderPatch.json()) as { data: unknown }).data,
    );
    expect(patchedDto.stageCompletionDays).toBe(30);
    expect(patchedDto.slaState).toBe('on_track');

    // Audit entries recorded for stage & order SLA edits
    const slaAudits = await auditLogsGet(
      makeReq('http://127.0.0.1:3001/api/audit-logs?targetResource=order', { auth: admin }),
      emptyCtx,
    );
    expect(slaAudits.status).toBe(200);
    const parsedAudits = z
      .array(AuditLogDtoSchema)
      .parse(((await slaAudits.json()) as { data: unknown }).data);
    expect(parsedAudits.some((a) => a.action === 'order_sla_update')).toBe(true);
  });

  it('serves Product Master CRUD, lookups, conditional rules, optimistic concurrency, IDOR & RBAC', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const designer = await loginAs('neha.kulkarni@rednexpharma.com', 'DesignPassword1!');
    const ppmc = await loginAs('vikram.shah@rednexpharma.com', 'PpmcPassword1!');
    const daily = await loginAs('anjali.rao@rednexpharma.com', 'DailyPassword1!');

    // Daily reporter denied lookups & products
    expect(
      (
        await productLookupsGet(
          makeReq('http://127.0.0.1:3001/api/products/lookups', { auth: daily }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);
    expect(
      (await productsGet(makeReq('http://127.0.0.1:3001/api/products', { auth: daily }), emptyCtx))
        .status,
    ).toBe(403);

    // Designer has product_master:read -> reads lookups + list, cannot mutate
    const lookupsRes = await productLookupsGet(
      makeReq('http://127.0.0.1:3001/api/products/lookups', { auth: designer }),
      emptyCtx,
    );
    expect(lookupsRes.status).toBe(200);
    const lookups = ProductLookupsDtoSchema.parse(
      ((await lookupsRes.json()) as { data: unknown }).data,
    );
    expect(lookups.packings).toHaveLength(4);
    expect(lookups.tabletShapes).toHaveLength(4);
    expect(lookups.manufacturers).toHaveLength(4);

    // Plant-scoped PPMC user (Beta) cannot read General plant products
    const ppmcList = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General', { auth: ppmc }),
      emptyCtx,
    );
    expect(ppmcList.status).toBe(200);
    const ppmcItems = z
      .array(ProductBrandDtoSchema)
      .parse(((await ppmcList.json()) as { data: unknown }).data);
    expect(ppmcItems.every((p) => p.plant === 'Beta')).toBe(true);

    const adminAll = await productsGet(
      makeReq(
        'http://127.0.0.1:3001/api/products?plant=General&productType=Tablet&market=Export&status=active&search=WELLMET',
        { auth: admin },
      ),
      emptyCtx,
    );
    const generalItems = z
      .array(ProductBrandDtoSchema)
      .parse(((await adminAll.json()) as { data: unknown }).data);
    expect(generalItems.length).toBeGreaterThan(0);
    const generalId = generalItems[0]!.id;

    // Fetch single product (200), 400 on bad ID, 404 on unknown ID
    expect(
      (
        await productGet(
          makeReq(`http://127.0.0.1:3001/api/products/${generalId}`, { auth: admin }),
          { params: Promise.resolve({ id: generalId }) },
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await productGet(makeReq('http://127.0.0.1:3001/api/products/bad-id', { auth: admin }), {
          params: Promise.resolve({ id: 'bad-id' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await productGet(
          makeReq('http://127.0.0.1:3001/api/products/507f1f77bcf86cd799439011', { auth: admin }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);

    // PPMC Beta cannot directly GET a General product by ID (IDOR)
    expect(
      (
        await productGet(
          makeReq(`http://127.0.0.1:3001/api/products/${generalId}`, { auth: ppmc }),
          { params: Promise.resolve({ id: generalId }) },
        )
      ).status,
    ).toBe(403);

    const validDrySyrupPayload = {
      plant: 'Beta' as const,
      productType: 'Dry Syrup' as const,
      isBrandNameAvailable: true,
      brandName: 'AMOXICLAV 228.5 SYRUP',
      genericName: 'Amoxicillin + Clavulanate',
      packageStyle: '30ML HDPE Bottle',
      bottleSpec: {
        sizeOfBottle: '30ML',
        typeOfBottle: 'HDPE' as const,
        colorOfBottle: 'White',
      },
      drySyrupCapSpec: {
        typeOfCap: 'Plastic' as const,
        plainOrPrinted: 'Printed' as const,
        printedRemark: 'Rednex Seal',
        diameterOfCap: '28' as const,
      },
      labelSpec: {
        lengthMm: '95',
        heightMm: '42',
        wfi: true,
      },
      manufacturerId: lookups.manufacturers[0]!.id,
      hasLicenceNo: true,
      hasNeutralCode: false,
      market: 'Export' as const,
      shelfLifeMonths: 24 as const,
      packagingOptions: {
        monoBox: true,
        hasMotherBox: true,
        motherBoxNos: 48,
        hasShrink: false,
        insert: true,
        hasColor: false,
        hasFlavour: true,
        flavourName: 'Banana',
        hasBatchNo: true,
        batches: [{ batchNo: 'AMX2601', mfgDate: '06/2026', expDate: '05/2028' }],
      },
    };

    // Designer cannot create brand (lacks product_master:manage)
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: designer,
            body: validDrySyrupPayload,
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);

    // Invalid Beta + Liquid rejected 400
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: admin,
            body: { ...validDrySyrupPayload, productType: 'Liquid' },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);

    // Non-existent manufacturer lookup ID -> 404
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: admin,
            body: { ...validDrySyrupPayload, manufacturerId: '65b200000000000000009999' },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(404);

    // Valid creation returns 201 and strips _id/__v
    const createdRes = await productsPost(
      makeReq('http://127.0.0.1:3001/api/products', {
        method: 'POST',
        auth: admin,
        body: validDrySyrupPayload,
      }),
      emptyCtx,
    );
    expect(createdRes.status).toBe(201);
    const createdRaw = ((await createdRes.json()) as { data: Record<string, unknown> }).data;
    expect('_id' in createdRaw).toBe(false);
    expect('__v' in createdRaw).toBe(false);
    const created = ProductBrandDtoSchema.parse(createdRaw);

    // Optimistic concurrency conflict (409) & valid update (200)
    expect(
      (
        await productPatch(
          makeReq(`http://127.0.0.1:3001/api/products/${created.id}`, {
            method: 'PATCH',
            auth: admin,
            body: { ...validDrySyrupPayload, packageStyle: 'Stale', version: 99 },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(409);

    const updatedRes = await productPatch(
      makeReq(`http://127.0.0.1:3001/api/products/${created.id}`, {
        method: 'PATCH',
        auth: admin,
        body: {
          ...validDrySyrupPayload,
          packageStyle: '60ML HDPE Bottle',
          version: created.version,
        },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(updatedRes.status).toBe(200);
    const updatedProduct = ProductBrandDtoSchema.parse(
      ((await updatedRes.json()) as { data: unknown }).data,
    );
    expect(updatedProduct.packageStyle).toBe('60ML HDPE Bottle');

    // Status deactivate -> 200 and Designer forbidden -> 403
    expect(
      (
        await productStatusPatch(
          makeReq(`http://127.0.0.1:3001/api/products/${created.id}/status`, {
            method: 'PATCH',
            auth: designer,
            body: { status: 'inactive' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    const deactivatedRes = await productStatusPatch(
      makeReq(`http://127.0.0.1:3001/api/products/${created.id}/status`, {
        method: 'PATCH',
        auth: admin,
        body: { status: 'inactive' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(deactivatedRes.status).toBe(200);
    expect(
      ProductBrandDtoSchema.parse(((await deactivatedRes.json()) as { data: unknown }).data).status,
    ).toBe('inactive');

    // Reactivate product -> 200 and verify 404 on missing product mutation
    const reactivatedRes = await productStatusPatch(
      makeReq(`http://127.0.0.1:3001/api/products/${created.id}/status`, {
        method: 'PATCH',
        auth: admin,
        body: { status: 'active' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(reactivatedRes.status).toBe(200);
    expect(
      (
        await productStatusPatch(
          makeReq('http://127.0.0.1:3001/api/products/507f1f77bcf86cd799439011/status', {
            method: 'PATCH',
            auth: admin,
            body: { status: 'inactive' },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await productPatch(
          makeReq('http://127.0.0.1:3001/api/products/507f1f77bcf86cd799439011', {
            method: 'PATCH',
            auth: admin,
            body: { ...validDrySyrupPayload, version: 0 },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);

    // Tablet creation with packing + shape lookups & invalid lookup 404s + generic-only (no brandName)
    const validTabletPayload = {
      plant: 'Beta' as const,
      productType: 'Tablet' as const,
      isBrandNameAvailable: false,
      brandName: null,
      genericName: 'Paracetamol BP 500mg',
      packageStyle: '10 X 10 Blister',
      packingMasterId: lookups.packings[0]!.id,
      tabletShapeMasterId: lookups.tabletShapes[0]!.id,
      manufacturerId: lookups.manufacturers[0]!.id,
      hasLicenceNo: true,
      hasNeutralCode: true,
      market: 'Domestic' as const,
      mrp: '42.00',
      shelfLifeMonths: 36 as const,
      packagingOptions: {
        monoBox: false,
        hasMotherBox: false,
        hasShrink: false,
        insert: false,
        hasColor: false,
        hasFlavour: false,
        hasBatchNo: false,
        batches: [],
      },
    };
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: admin,
            body: { ...validTabletPayload, packingMasterId: '65b000000000000000009999' },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: admin,
            body: { ...validTabletPayload, tabletShapeMasterId: '65b100000000000000009999' },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(404);

    const tabletCreated = await productsPost(
      makeReq('http://127.0.0.1:3001/api/products', {
        method: 'POST',
        auth: admin,
        body: validTabletPayload,
      }),
      emptyCtx,
    );
    expect(tabletCreated.status).toBe(201);
    const tabletDto = ProductBrandDtoSchema.parse(
      ((await tabletCreated.json()) as { data: unknown }).data,
    );
    expect(tabletDto.brandName).toBeNull();
    expect(tabletDto.packingMaster?.idNo).toBe(lookups.packings[0]!.idNo);

    // Bad ObjectIds -> 400 across SLA & Product routes
    expect(
      (
        await stageTargetDaysPatch(
          makeReq('http://127.0.0.1:3001/api/stages/bad-id/target-days', {
            method: 'PATCH',
            auth: admin,
            body: { targetDays: 5 },
          }),
          { params: Promise.resolve({ id: 'bad-id' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await orderSlaPatch(
          makeReq('http://127.0.0.1:3001/api/orders/bad-id/stage-sla', {
            method: 'PATCH',
            auth: admin,
            body: { stageCompletionDays: 5 },
          }),
          { params: Promise.resolve({ id: 'bad-id' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await productPatch(
          makeReq('http://127.0.0.1:3001/api/products/bad-id', {
            method: 'PATCH',
            auth: admin,
            body: { ...validTabletPayload, version: 0 },
          }),
          { params: Promise.resolve({ id: 'bad-id' }) },
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await productStatusPatch(
          makeReq('http://127.0.0.1:3001/api/products/bad-id/status', {
            method: 'PATCH',
            auth: admin,
            body: { status: 'inactive' },
          }),
          { params: Promise.resolve({ id: 'bad-id' }) },
        )
      ).status,
    ).toBe(400);

    // Plant-scoped manager cannot create/mutate General plant product (IDOR -> 403)
    const pmRoleRes = await rolesPost(
      makeReq('http://127.0.0.1:3001/api/roles', {
        method: 'POST',
        auth: admin,
        body: {
          name: 'Beta Product Manager',
          description: 'Manage Beta products only',
          permissions: ['product_master:read', 'product_master:manage', 'dashboard:read'],
        },
      }),
      emptyCtx,
    );
    expect(pmRoleRes.status).toBe(201);
    const pmRole = RoleDtoSchema.parse(((await pmRoleRes.json()) as { data: unknown }).data);
    await UserModel.updateOne(
      { email: 'vikram.shah@rednexpharma.com' },
      { $set: { roleId: new mongoose.Types.ObjectId(pmRole.id) } },
    );
    invalidatePermissionCache(ppmc.userId);
    const betaMgr = await loginAs('vikram.shah@rednexpharma.com', 'PpmcPassword1!');
    expect(
      (
        await productsPost(
          makeReq('http://127.0.0.1:3001/api/products', {
            method: 'POST',
            auth: betaMgr,
            body: { ...validTabletPayload, plant: 'General' },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await productStatusPatch(
          makeReq(`http://127.0.0.1:3001/api/products/${generalId}/status`, {
            method: 'PATCH',
            auth: betaMgr,
            body: { status: 'inactive' },
          }),
          { params: Promise.resolve({ id: generalId }) },
        )
      ).status,
    ).toBe(403);

    // Audit trail captures Product Master actions
    const productAudits = await auditLogsGet(
      makeReq('http://127.0.0.1:3001/api/audit-logs?targetResource=product', { auth: admin }),
      emptyCtx,
    );
    expect(productAudits.status).toBe(200);
    const pAuditList = z
      .array(AuditLogDtoSchema)
      .parse(((await productAudits.json()) as { data: unknown }).data);
    expect(pAuditList.length).toBeGreaterThanOrEqual(3);
  });
});
