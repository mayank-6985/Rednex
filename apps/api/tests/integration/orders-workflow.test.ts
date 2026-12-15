import {
  AuditLogDtoSchema,
  NextOrderNumberDtoSchema,
  ProductBrandDtoSchema,
  RecentOrderDtoSchema,
  SalesOrderDetailDtoSchema,
} from '@rednex/contracts';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { POST as loginPost } from '../../app/api/auth/login/route';
import { GET as auditLogsGet } from '../../app/api/audit-logs/route';
import { GET as ordersGet, POST as ordersPost } from '../../app/api/orders/route';
import { GET as nextOrderNoGet } from '../../app/api/orders/next-number/route';
import { GET as orderGet, PATCH as orderPatch } from '../../app/api/orders/[id]/route';
import { POST as orderCancelPost } from '../../app/api/orders/[id]/cancel/route';
import { PATCH as orderStagePatch } from '../../app/api/orders/[id]/stages/[stageKey]/route';
import { POST as orderCommentPost } from '../../app/api/orders/[id]/comments/route';
import { GET as productsGet } from '../../app/api/products/route';
import { resetEnvCache } from '@/config/env';
import { connectToDatabase, disconnectDatabase } from '@/db/connection';
import { runSeed } from '@/db/seed';
import { invalidatePermissionCache } from '@/lib/permissionCache';
import { RoleModel } from '@/repositories/role.repository';
import { UserModel } from '@/repositories/user.repository';
import { ProductModel } from '@/repositories/product.repository';
import { OrderModel } from '@/repositories/order.repository';

const require = createRequire(import.meta.url);
const indexMigration = require('../../migrations/20261214000001-create-indexes.cjs') as {
  up: (db: mongoose.mongo.Db) => Promise<void>;
};
const productSlaMigration =
  require('../../migrations/20261215000002-product-master-and-order-sla.cjs') as {
    up: (db: mongoose.mongo.Db) => Promise<void>;
  };
const salesOrderMigration = require('../../migrations/20261215000003-sales-order-workflow.cjs') as {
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
  options: { method?: string; body?: unknown; auth?: SessionAuth | null } = {},
): Request {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    Origin: ORIGIN,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.auth) {
    headers.Cookie = options.auth.cookie;
    headers['X-CSRF-Token'] = options.auth.csrfToken;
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
  const cookie = setCookie.split(';')[0] ?? '';
  const json = (await res.json()) as { data: { csrfToken: string; user: { id: string } } };
  return { cookie, csrfToken: json.data.csrfToken, userId: json.data.user.id };
}

describe('Sales Orders CRUD, stage RBAC isolation, rate stripping, and comments', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1 },
    });
    process.env.MONGODB_URI = replSet.getUri();
    process.env.MONGODB_DB_NAME = 'rednex_orders_test';
    process.env.SESSION_SECRET = 'test-session-secret-minimum-32-chars-value';
    process.env.ALLOWED_WEB_ORIGINS = ORIGIN;
    process.env.COOKIE_SECURE = 'false';
    resetEnvCache();
    await connectToDatabase();
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (replSet) {
      await replSet.stop({ doCleanup: true, force: true });
    }
  });

  beforeEach(async () => {
    invalidatePermissionCache();
    const db = mongoose.connection.db!;
    const collections = await db.listCollections().toArray();
    for (const col of collections) {
      await db.collection(col.name).deleteMany({});
    }
    await indexMigration.up(db);
    await productSlaMigration.up(db);
    await salesOrderMigration.up(db);
    await runSeed();
  });

  it('creates a Tablet order with foil calculations, strips rate/amount for non-admins, and isolates stage access strictly to QC', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const qc = await loginAs('rajesh.mehta@rednexpharma.com', 'QcPassword1!');
    const ppmc = await loginAs('vikram.shah@rednexpharma.com', 'PpmcPassword1!');
    const daily = await loginAs('anjali.rao@rednexpharma.com', 'DailyPassword1!');

    // Non-admin cannot preview next order number or create orders
    expect(
      (
        await nextOrderNoGet(
          makeReq('http://127.0.0.1:3001/api/orders/next-number?plant=General&productType=Tablet', {
            auth: qc,
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);

    const nextNoRes = await nextOrderNoGet(
      makeReq(
        'http://127.0.0.1:3001/api/orders/next-number?plant=General&productType=Tablet&orderDate=2026-12-15',
        { auth: admin },
      ),
      emptyCtx,
    );
    expect(nextNoRes.status).toBe(200);
    const nextNo = NextOrderNumberDtoSchema.parse(
      ((await nextNoRes.json()) as { data: unknown }).data,
    );
    expect(nextNo.nextOrderNo).toBe('RED-GT-2026-12-0001');

    // Look up General Tablet brand from Product Master
    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General&productType=Tablet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const products = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data);
    const wellmet = products[0]!;

    // QC denied creating an order
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: qc,
            body: {
              plant: 'General',
              productType: 'Tablet',
              orderDate: '2026-12-15',
              partyName: 'Unauthorized Party',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 36,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);

    // Mismatched product plant/type rejected with 400
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: admin,
            body: {
              plant: 'Beta',
              productType: 'Tablet',
              orderDate: '2026-12-15',
              partyName: 'Mismatch Party',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 36,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);

    // Admin creates valid General Tablet order
    const createRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: admin,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'Apex Lifesciences',
          productId: wellmet.id,
          qtyBox: 3000,
          qtyStrip: 30000,
          qtyNos: 120000,
          shelfLifeMonths: 36,
          rate: 17.5,
          remarks: 'Priority export dispatch',
        },
      }),
      emptyCtx,
    );
    expect(createRes.status).toBe(201);
    const created = SalesOrderDetailDtoSchema.parse(
      ((await createRes.json()) as { data: unknown }).data,
    );
    expect(created.orderNo).toBe('RED-GT-2026-12-0001');
    expect(created.stageKey).toBe('pis');
    expect(created.rate).toBe(17.5);
    expect(created.amount).toBe(2100000);
    expect(created.canViewRates).toBe(true);
    expect(created.printedFoilKg).toBe(13.44);
    expect(created.baseFoilKg).toBe(27);
    expect(created.brandSnapshot?.genericName).toBe(wellmet.genericName);
    expect(created.qtyDisplay).toBe('3,000 box / 30,000 strip / 1,20,000 nos');

    // Admin saves sensitive Artwork draft & PIS data
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/artwork`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: { monoBoxCode: 'SECRET-ART-01' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'artwork' }) },
        )
      ).status,
    ).toBe(200);

    // PPMC (Beta-scoped) cannot read General order (IDOR 403)
    expect(
      (
        await orderGet(makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, { auth: ppmc }), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status,
    ).toBe(403);

    // Daily Reporter denied reading order detail & posting comments
    expect(
      (
        await orderGet(makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, { auth: daily }), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status,
    ).toBe(403);

    // QC (General-scoped) reads order: rate/amount STRIPPED, ONLY `qc` in accessibleStageKeys & stageData!
    const qcGetRes = await orderGet(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, { auth: qc }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(qcGetRes.status).toBe(200);
    const qcOrder = SalesOrderDetailDtoSchema.parse(
      ((await qcGetRes.json()) as { data: unknown }).data,
    );
    expect(qcOrder.canViewRates).toBe(false);
    expect(qcOrder.rate).toBeNull();
    expect(qcOrder.amount).toBeNull();
    expect(qcOrder.accessibleStageKeys).toEqual(['qc']);
    expect(qcOrder.editableStageKeys).toEqual(['qc']);
    expect(Object.keys(qcOrder.stageData)).toEqual(['qc']);

    // QC trying to modify Artwork or Dispatch or PIS -> 403 FORBIDDEN!
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/artwork`, {
            method: 'PATCH',
            auth: qc,
            body: { mode: 'draft', data: { monoBoxCode: 'HACK' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'artwork' }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/dispatch`, {
            method: 'PATCH',
            auth: qc,
            body: {
              mode: 'complete',
              data: { dispatchDate: '2026-12-20', isPartialDispatch: false, dispatchQty: 120000 },
            },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'dispatch' }) },
        )
      ).status,
    ).toBe(403);

    // QC CAN save draft and complete QC stage
    const qcDraftRes = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/qc`, {
        method: 'PATCH',
        auth: qc,
        body: { mode: 'draft', data: { receiveDate: '2026-12-16' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'qc' }) },
    );
    expect(qcDraftRes.status).toBe(200);
    const qcDraftDto = SalesOrderDetailDtoSchema.parse(
      ((await qcDraftRes.json()) as { data: unknown }).data,
    );
    expect(qcDraftDto.rate).toBeNull();
    expect(qcDraftDto.stageData.qc?.receiveDate).toBe('2026-12-16');

    const qcCompleteInvalid = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/qc`, {
        method: 'PATCH',
        auth: qc,
        body: { mode: 'complete', data: { receiveDate: '2026-12-16' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'qc' }) },
    );
    expect(qcCompleteInvalid.status).toBe(400);

    // Admin completing PIS advances order to next active stage (`artwork`) and keeps QA independent
    const pisComplete = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/pis`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'complete', data: { documentsRequired: ['Packing Spec', 'COA'] } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'pis' }) },
    );
    expect(pisComplete.status).toBe(200);
    const afterPis = SalesOrderDetailDtoSchema.parse(
      ((await pisComplete.json()) as { data: unknown }).data,
    );
    expect(afterPis.stageKey).toBe('artwork');
    expect(afterPis.stageStatuses.pis).toBe('completed');
    expect(afterPis.stageStatuses.artwork).toBe('in_progress');

    // Completing independent QA does NOT advance main stageKey
    const qaComplete = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/qa`, {
        method: 'PATCH',
        auth: admin,
        body: {
          mode: 'complete',
          data: {
            bmrNo: 'BMR-1',
            bmrIssueDate: '2026-12-15',
            bmrReceivedDate: '2026-12-16',
            bprNo: 'BPR-1',
            bprIssueDate: '2026-12-15',
            bprReceivedDate: '2026-12-16',
          },
        },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'qa' }) },
    );
    expect(qaComplete.status).toBe(200);
    const afterQa = SalesOrderDetailDtoSchema.parse(
      ((await qaComplete.json()) as { data: unknown }).data,
    );
    expect(afterQa.stageKey).toBe('artwork');
    expect(afterQa.qaStatus).toBe('APPROVED');

    // Completing Dispatch marks order DISPATCHED
    const dispatchRes = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/dispatch`, {
        method: 'PATCH',
        auth: admin,
        body: {
          mode: 'complete',
          data: { dispatchDate: '2026-12-22', isPartialDispatch: false, dispatchQty: 120000 },
        },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'dispatch' }) },
    );
    expect(dispatchRes.status).toBe(200);
    const dispatched = SalesOrderDetailDtoSchema.parse(
      ((await dispatchRes.json()) as { data: unknown }).data,
    );
    expect(dispatched.status).toBe('DISPATCHED');
    expect(dispatched.stageKey).toBe('dispatched');

    // Stage edits on DISPATCHED order blocked with 409
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/qc`, {
            method: 'PATCH',
            auth: qc,
            body: { mode: 'draft', data: { receiveDate: '2026-12-23' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'qc' }) },
        )
      ).status,
    ).toBe(409);

    // Comments work cleanly for QC & Admin; empty comment rejected 400
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
            method: 'POST',
            auth: qc,
            body: { body: '   ' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(400);

    const commentRes = await orderCommentPost(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
        method: 'POST',
        auth: qc,
        body: { body: '@Arvind stability testing looks clean.' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(commentRes.status).toBe(201);
    const withComment = SalesOrderDetailDtoSchema.parse(
      ((await commentRes.json()) as { data: unknown }).data,
    );
    expect(withComment.comments).toHaveLength(1);
    expect(withComment.rate).toBeNull();
  });

  it('supports editing, cancelling, date/status filtering, optimistic concurrency, and audit logging', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const qc = await loginAs('rajesh.mehta@rednexpharma.com', 'QcPassword1!');

    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=Beta&productType=Dry%20Syrup', {
        auth: admin,
      }),
      emptyCtx,
    );
    const drySyrup = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

    const createdRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: admin,
        body: {
          plant: 'Beta',
          productType: 'Dry Syrup',
          orderDate: '2026-12-10',
          partyName: 'NovaCare',
          productId: drySyrup.id,
          qtyNos: 20000,
          shelfLifeMonths: 36,
          rate: 12,
        },
      }),
      emptyCtx,
    );
    const created = SalesOrderDetailDtoSchema.parse(
      ((await createdRes.json()) as { data: unknown }).data,
    );

    // Filter orders list by status, fromDate, toDate
    const listFiltered = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?status=pis&fromDate=2026-12-09&toDate=2026-12-11', {
        auth: admin,
      }),
      emptyCtx,
    );
    expect(listFiltered.status).toBe(200);
    const filteredItems = z
      .array(RecentOrderDtoSchema)
      .parse(((await listFiltered.json()) as { data: unknown }).data);
    expect(filteredItems.some((o) => o.id === created.id)).toBe(true);

    // Stale optimistic concurrency PATCH -> 409
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
            method: 'PATCH',
            auth: admin,
            body: { partyName: 'Stale', version: 99 },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(409);

    // Valid edit recomputes amount & increments version
    const editRes = await orderPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { qtyNos: 25000, mfgCode: 'MFG-2026-01', mrp: '110.00', version: created.version },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(editRes.status).toBe(200);
    const edited = SalesOrderDetailDtoSchema.parse(
      ((await editRes.json()) as { data: unknown }).data,
    );
    expect(edited.amount).toBe(300000);
    expect(edited.mfgCode).toBe('MFG-2026-01');
    expect(edited.version).toBe(created.version + 1);

    // Non-admin cannot cancel order
    expect(
      (
        await orderCancelPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
            method: 'POST',
            auth: qc,
            body: { reason: 'No access' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    // Admin cancels order -> blocks repeat cancel & stage edits with 409
    const cancelRes = await orderCancelPost(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
        method: 'POST',
        auth: admin,
        body: { reason: 'Customer deferred delivery' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(cancelRes.status).toBe(200);
    const cancelled = SalesOrderDetailDtoSchema.parse(
      ((await cancelRes.json()) as { data: unknown }).data,
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelReason).toBe('Customer deferred delivery');

    expect(
      (
        await orderCancelPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
            method: 'POST',
            auth: admin,
            body: {},
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(409);

    // Audit trail records order_create, order_update, order_cancel
    const auditRes = await auditLogsGet(
      makeReq(`http://127.0.0.1:3001/api/audit-logs?targetResource=order&targetId=${created.id}`, {
        auth: admin,
      }),
      emptyCtx,
    );
    const audits = z
      .array(AuditLogDtoSchema)
      .parse(((await auditRes.json()) as { data: unknown }).data);
    const actions = audits.map((a) => a.action);
    expect(actions).toContain('order_create');
    expect(actions).toContain('order_update');
    expect(actions).toContain('order_cancel');

    // Invalid IDs / missing orders return 400 / 404
    expect(
      (
        await orderGet(makeReq('http://127.0.0.1:3001/api/orders/bad-id', { auth: admin }), {
          params: Promise.resolve({ id: 'bad-id' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await orderGet(
          makeReq('http://127.0.0.1:3001/api/orders/507f1f77bcf86cd799439011', { auth: admin }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439011' }) },
        )
      ).status,
    ).toBe(404);
  });

  it('covers status filters, read-only stage permissions, rate tampering denial, and error branches', async () => {
    const admin = await loginAs('admin@rednexpharma.com', 'AdminPassword1!');
    const daily = await loginAs('anjali.rao@rednexpharma.com', 'DailyPassword1!');

    // Filter list by status=cancelled, dispatched, active, and search
    for (const st of ['cancelled', 'dispatched', 'active']) {
      const r = await ordersGet(
        makeReq(`http://127.0.0.1:3001/api/orders?status=${st}&search=RDX`, { auth: admin }),
        emptyCtx,
      );
      expect(r.status).toBe(200);
    }

    // Create a custom role with orders:create + orders:update + qc:read (NO orders:rate:read, NO qc:update)
    const creatorRole = await RoleModel.create({
      key: 'order_entry_limited',
      name: 'Order Entry Limited',
      description: 'Creates orders without pricing and views QC only',
      isSystem: false,
      permissions: ['orders:read', 'orders:create', 'orders:update', 'qc:read'],
    });
    const limitedUser = await UserModel.findOne({ email: 'rajesh.mehta@rednexpharma.com' });
    limitedUser!.roleId = creatorRole._id;
    limitedUser!.plantScope = 'All';
    await limitedUser!.save();
    invalidatePermissionCache();
    const limited = await loginAs('rajesh.mehta@rednexpharma.com', 'QcPassword1!');

    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General&productType=Tablet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const tablet = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

    // Trying to set rate without orders:rate:read -> 403
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: limited,
            body: {
              plant: 'General',
              productType: 'Tablet',
              orderDate: '2026-12-15',
              partyName: 'Rate Hack Co',
              productId: tablet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 36,
              rate: 50,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);

    // Creating order without rate succeeds cleanly with null rate/amount
    const noRateRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: limited,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'No Rate Co',
          productId: tablet.id,
          qtyBox: 100,
          qtyStrip: 1000,
          qtyNos: 10000,
          shelfLifeMonths: 36,
        },
      }),
      emptyCtx,
    );
    expect(noRateRes.status).toBe(201);
    const created = SalesOrderDetailDtoSchema.parse(
      ((await noRateRes.json()) as { data: unknown }).data,
    );
    expect(created.rate).toBeNull();
    expect(created.amount).toBeNull();
    expect(created.accessibleStageKeys).toEqual(['qc']);
    expect(created.editableStageKeys).toEqual([]);

    // Trying to edit rate without orders:rate:read -> 403
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
            method: 'PATCH',
            auth: limited,
            body: { rate: 10, version: created.version },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    // Read-only QC user denied stage mutation (403)
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/qc`, {
            method: 'PATCH',
            auth: limited,
            body: { mode: 'draft', data: { receiveDate: '2026-12-16' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'qc' }) },
        )
      ).status,
    ).toBe(403);

    // Unknown stage key -> 400
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/nonexistent`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: {} },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'nonexistent' }) },
        )
      ).status,
    ).toBe(400);

    // Inactive product rejected -> 400
    await ProductModel.updateOne({ _id: tablet.id }, { $set: { status: 'inactive' } });
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: admin,
            body: {
              plant: 'General',
              productType: 'Tablet',
              orderDate: '2026-12-15',
              partyName: 'Inactive Co',
              productId: tablet.id,
              qtyBox: 10,
              qtyStrip: 100,
              qtyNos: 1000,
              shelfLifeMonths: 36,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);

    // Daily Reporter denied commenting (403)
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
            method: 'POST',
            auth: daily,
            body: { body: 'Unauthorized' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    // Missing order 404 across patch, cancel, stage, comment
    const missingId = '507f1f77bcf86cd799439011';
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingId}`, {
            method: 'PATCH',
            auth: admin,
            body: { partyName: 'X', version: 0 },
          }),
          { params: Promise.resolve({ id: missingId }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderCancelPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingId}/cancel`, {
            method: 'POST',
            auth: admin,
            body: {},
          }),
          { params: Promise.resolve({ id: missingId }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingId}/stages/qc`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: {} },
          }),
          { params: Promise.resolve({ id: missingId, stageKey: 'qc' }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingId}/comments`, {
            method: 'POST',
            auth: admin,
            body: { body: 'Missing order' },
          }),
          { params: Promise.resolve({ id: missingId }) },
        )
      ).status,
    ).toBe(404);

    // Full edit fields including qtyBox, qtyStrip, orderDate, shelfLife, remarks, rate
    const fullEdit = await orderPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
        method: 'PATCH',
        auth: admin,
        body: {
          orderDate: '2026-12-16',
          partyName: 'Updated Party',
          qtyBox: 200,
          qtyStrip: 2000,
          qtyNos: 20000,
          shelfLifeMonths: 48,
          remarks: 'Revised qty',
          rate: 5,
          version: created.version,
        },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(fullEdit.status).toBe(200);
    const updatedDto = SalesOrderDetailDtoSchema.parse(
      ((await fullEdit.json()) as { data: unknown }).data,
    );
    expect(updatedDto.printedFoilKg).toBe(2.24);

    // Read seeded order without qty/brandSnapshot (fallback branches)
    const legacy = await OrderModel.findOne({ orderNo: 'RDX-BD-2026-12-0001' }).lean();
    const legacyRes = await orderGet(
      makeReq(`http://127.0.0.1:3001/api/orders/${legacy!._id.toHexString()}`, { auth: admin }),
      { params: Promise.resolve({ id: legacy!._id.toHexString() }) },
    );
    expect(legacyRes.status).toBe(200);

    // Cancel without reason, then attempt editing cancelled order -> 409
    const cancelledRes = await orderCancelPost(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
        method: 'POST',
        auth: admin,
        body: {},
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(cancelledRes.status).toBe(200);
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
            method: 'PATCH',
            auth: admin,
            body: { partyName: 'Blocked', version: updatedDto.version + 1 },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(409);
  });
});
