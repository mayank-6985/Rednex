import {
  NextOrderNumberDtoSchema,
  ProductBrandDtoSchema,
  RecentOrderDtoSchema,
  SalesOrderDetailDtoSchema,
  StageDefinitionDtoSchema,
} from '@sanolet/contracts';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { POST as loginPost } from '../../app/api/auth/login/route';
import { POST as stagesPost } from '../../app/api/stages/route';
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
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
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
  const cookie = (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const json = (await res.json()) as { data: { csrfToken: string; user: { id: string } } };
  return { cookie, csrfToken: json.data.csrfToken, userId: json.data.user.id };
}

async function setupDynamicProcesses(admin: SessionAuth) {
  const step1 = await stagesPost(
    makeReq('http://127.0.0.1:3001/api/stages', {
      method: 'POST',
      auth: admin,
      body: {
        label: 'Intake Review',
        description: 'Initial intake check',
        colorToken: 'sky',
        targetDays: 3,
        isTerminal: false,
        showInSidebar: true,
        fields: [
          { key: 'reviewer', label: 'Reviewer', type: 'text', required: true },
          { key: 'batch_kg', label: 'Batch KG', type: 'number', required: true },
          {
            key: 'decision',
            label: 'Decision',
            type: 'select',
            required: true,
            options: ['Approve', 'Hold'],
          },
          {
            key: 'docs',
            label: 'Documents',
            type: 'multi_select',
            required: true,
            options: ['COA', 'Packing Spec'],
          },
          { key: 'review_date', label: 'Review Date', type: 'date', required: true },
          { key: 'urgent', label: 'Urgent', type: 'boolean', required: true },
          { key: 'remarks', label: 'Remarks', type: 'textarea', required: false },
        ],
      },
    }),
    emptyCtx,
  );
  expect(step1.status).toBe(201);

  const step2 = await stagesPost(
    makeReq('http://127.0.0.1:3001/api/stages', {
      method: 'POST',
      auth: admin,
      body: {
        label: 'Quality Release',
        description: 'QC check',
        colorToken: 'cyan',
        targetDays: 2,
        isTerminal: false,
        showInSidebar: true,
        fields: [
          { key: 'receive_date', label: 'Receive Date', type: 'date', required: true },
          { key: 'qc_note', label: 'QC Note', type: 'text', required: false },
        ],
      },
    }),
    emptyCtx,
  );
  expect(step2.status).toBe(201);

  const step3 = await stagesPost(
    makeReq('http://127.0.0.1:3001/api/stages', {
      method: 'POST',
      auth: admin,
      body: {
        label: 'Final Dispatch',
        description: 'Completes order',
        colorToken: 'emerald',
        targetDays: null,
        isTerminal: true,
        showInSidebar: true,
        fields: [{ key: 'lr_no', label: 'LR No', type: 'text', required: true }],
      },
    }),
    emptyCtx,
  );
  expect(step3.status).toBe(201);
  const all = z
    .array(StageDefinitionDtoSchema)
    .parse(((await step3.json()) as { data: unknown }).data);

  // Grant dynamic process permissions strictly to QC role
  await RoleModel.updateOne(
    { key: 'qc' },
    { $addToSet: { permissions: { $each: ['quality_release:read', 'quality_release:update'] } } },
  );
  invalidatePermissionCache();
  return all;
}

describe('Sales Orders CRUD, dynamic process forms, RBAC isolation, rate stripping, and comments', () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      binary: { version: '7.0.24' },
      replSet: { count: 1 },
    });
    process.env.MONGODB_URI = replSet.getUri();
    process.env.MONGODB_DB_NAME = 'sanolet_orders_test';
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

  it('creates orders with dynamic processes, enforces all 7 field validations & rejects operator injection, strips rates, and isolates per-process RBAC', async () => {
    const admin = await loginAs('admin@sanolet.com', 'AdminPassword1!');
    await setupDynamicProcesses(admin);
    const qc = await loginAs('rajesh.mehta@sanolet.com', 'QcPassword1!');
    const ppmc = await loginAs('vikram.shah@sanolet.com', 'PpmcPassword1!');
    const daily = await loginAs('anjali.rao@sanolet.com', 'DailyPassword1!');

    const nextNoRes = await nextOrderNoGet(
      makeReq(
        'http://127.0.0.1:3001/api/orders/next-number?plant=General&productType=Tablet&orderDate=2026-12-15',
        { auth: admin },
      ),
      emptyCtx,
    );
    expect(nextNoRes.status).toBe(200);
    expect(
      NextOrderNumberDtoSchema.parse(((await nextNoRes.json()) as { data: unknown }).data)
        .nextOrderNo,
    ).toBe('SNL-GT-2026-12-0001');

    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General&productType=Tablet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const wellmet = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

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
    expect(created.orderNo).toBe('SNL-GT-2026-12-0001');
    expect(created.stageKey).toBe('intake_review');
    expect(created.rate).toBe(17.5);
    expect(created.amount).toBe(2100000);
    expect(created.printedFoilKg).toBe(13.44);
    expect(created.baseFoilKg).toBe(27);

    // PPMC (Beta-scoped) cannot read General order (IDOR 403)
    expect(
      (
        await orderGet(makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, { auth: ppmc }), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status,
    ).toBe(403);

    // Daily Reporter denied
    expect(
      (
        await orderGet(makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, { auth: daily }), {
          params: Promise.resolve({ id: created.id }),
        })
      ).status,
    ).toBe(403);

    // QC sees ONLY quality_release, with rate/amount strictly stripped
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
    expect(qcOrder.accessibleStageKeys).toEqual(['quality_release']);
    expect(qcOrder.editableStageKeys).toEqual(['quality_release']);

    // QC denied mutating intake_review (403)
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
            method: 'PATCH',
            auth: qc,
            body: { mode: 'draft', data: { reviewer: 'Hack' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
        )
      ).status,
    ).toBe(403);

    // Operator injection & unknown field rejected with 400
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: { $ne: 'x' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
        )
      ).status,
    ).toBe(400);

    // Invalid dropdown option rejected with 400
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
            method: 'PATCH',
            auth: admin,
            body: {
              mode: 'complete',
              data: {
                reviewer: 'Arvind',
                batch_kg: 120,
                decision: 'ForgedOption',
                docs: ['COA'],
                review_date: '2026-12-16',
                urgent: false,
              },
            },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
        )
      ).status,
    ).toBe(400);

    // Completing Intake Review with all 7 field types advances to Quality Release
    const draftIntake = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'draft', data: { reviewer: 'Draft Reviewer' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
    );
    expect(draftIntake.status).toBe(200);

    const completeIntake = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
        method: 'PATCH',
        auth: admin,
        body: {
          mode: 'complete',
          data: {
            reviewer: 'Arvind Deshmukh',
            batch_kg: '120.5',
            decision: 'Approve',
            docs: ['COA', 'Packing Spec'],
            review_date: '2026-12-16',
            urgent: true,
            remarks: 'Cleared',
          },
        },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
    );
    expect(completeIntake.status).toBe(200);
    const afterIntake = SalesOrderDetailDtoSchema.parse(
      ((await completeIntake.json()) as { data: unknown }).data,
    );
    expect(afterIntake.stageKey).toBe('quality_release');
    expect(afterIntake.stageStatuses.intake_review).toBe('completed');
    expect(afterIntake.stageData.intake_review?.batch_kg).toBe(120.5);

    // Draft save on an already completed stage keeps its status completed
    const reDraft = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/intake_review`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'draft', data: { remarks: 'Follow-up note' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'intake_review' }) },
    );
    expect(reDraft.status).toBe(200);
    expect(
      SalesOrderDetailDtoSchema.parse(((await reDraft.json()) as { data: unknown }).data)
        .stageStatuses.intake_review,
    ).toBe('completed');

    // Editing order details (date, qty, mfgCode, mrp, remarks) recomputes foil/amount
    const editedOrder = await orderPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
        method: 'PATCH',
        auth: admin,
        body: {
          orderDate: '2026-12-16',
          qtyBox: 3500,
          qtyStrip: 35000,
          qtyNos: 140000,
          mfgCode: 'MFG-77',
          mrp: '199.00',
          remarks: 'Updated dispatch note',
          shelfLifeMonths: 24,
          version: afterIntake.version + 1,
        },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(editedOrder.status).toBe(200);

    // QC saves draft & completes Quality Release -> moves into Final Dispatch (terminal)
    const qcComplete = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/quality_release`, {
        method: 'PATCH',
        auth: qc,
        body: { mode: 'complete', data: { receive_date: '2026-12-17', qc_note: 'Pass' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'quality_release' }) },
    );
    expect(qcComplete.status).toBe(200);
    expect(
      SalesOrderDetailDtoSchema.parse(((await qcComplete.json()) as { data: unknown }).data)
        .stageKey,
    ).toBe('final_dispatch');

    // Completing Final Dispatch transitions order status to DISPATCHED
    const finalComplete = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/final_dispatch`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'complete', data: { lr_no: 'LR-9988' } },
      }),
      { params: Promise.resolve({ id: created.id, stageKey: 'final_dispatch' }) },
    );
    expect(finalComplete.status).toBe(200);
    const dispatched = SalesOrderDetailDtoSchema.parse(
      ((await finalComplete.json()) as { data: unknown }).data,
    );
    expect(dispatched.status).toBe('DISPATCHED');

    // Comments work & further stage edits blocked (409)
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/quality_release`, {
            method: 'PATCH',
            auth: qc,
            body: { mode: 'draft', data: { receive_date: '2026-12-20' } },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'quality_release' }) },
        )
      ).status,
    ).toBe(409);

    const commentRes = await orderCommentPost(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
        method: 'POST',
        auth: qc,
        body: { body: '@Arvind release completed.' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(commentRes.status).toBe(201);

    // Plant-scoped PPMC denied across mutate/cancel/stage/comment (403)
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
            method: 'PATCH',
            auth: ppmc,
            body: { partyName: 'CrossPlant', version: dispatched.version },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await orderCancelPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
            method: 'POST',
            auth: ppmc,
            body: {},
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/stages/quality_release`, {
            method: 'PATCH',
            auth: ppmc,
            body: { mode: 'draft', data: {} },
          }),
          { params: Promise.resolve({ id: created.id, stageKey: 'quality_release' }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
            method: 'POST',
            auth: ppmc,
            body: { body: 'Blocked cross-plant comment' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    // Daily Reporter denied listOrders & addComment
    expect(
      (await ordersGet(makeReq('http://127.0.0.1:3001/api/orders', { auth: daily }), emptyCtx))
        .status,
    ).toBe(403);
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/comments`, {
            method: 'POST',
            auth: daily,
            body: { body: 'Blocked' },
          }),
          { params: Promise.resolve({ id: created.id }) },
        )
      ).status,
    ).toBe(403);

    // Invalid query parameters rejected with 400 (parseSearchQuery)
    expect(
      (
        await ordersGet(
          makeReq('http://127.0.0.1:3001/api/orders?page=0&limit=9999', { auth: admin }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);

    // Missing order returns 404 across order endpoints
    const missingOrderId = '507f1f77bcf86cd799439099';
    expect(
      (
        await orderGet(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingOrderId}`, { auth: admin }),
          { params: Promise.resolve({ id: missingOrderId }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingOrderId}`, {
            method: 'PATCH',
            auth: admin,
            body: { partyName: 'Missing', version: 0 },
          }),
          { params: Promise.resolve({ id: missingOrderId }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderCancelPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingOrderId}/cancel`, {
            method: 'POST',
            auth: admin,
            body: {},
          }),
          { params: Promise.resolve({ id: missingOrderId }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingOrderId}/stages/intake_review`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: {} },
          }),
          { params: Promise.resolve({ id: missingOrderId, stageKey: 'intake_review' }) },
        )
      ).status,
    ).toBe(404);
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${missingOrderId}/comments`, {
            method: 'POST',
            auth: admin,
            body: { body: 'Missing order' },
          }),
          { params: Promise.resolve({ id: missingOrderId }) },
        )
      ).status,
    ).toBe(404);

    // Date, status=dispatched, stage, and SLA filters
    expect(
      (
        await ordersGet(
          makeReq(
            'http://127.0.0.1:3001/api/orders?status=dispatched&fromDate=2026-12-01&toDate=2026-12-31&sla=overdue',
            { auth: admin },
          ),
          emptyCtx,
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await ordersGet(
          makeReq('http://127.0.0.1:3001/api/orders?stage=final_dispatch&sla=due_soon', {
            auth: admin,
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(200);
  });

  it('supports unassigned order creation when 0 processes exist, optimistic concurrency, filtering, cancellation, and missing process 404', async () => {
    const admin = await loginAs('admin@sanolet.com', 'AdminPassword1!');
    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=Beta&productType=Dry%20Syrup', {
        auth: admin,
      }),
      emptyCtx,
    );
    const drySyrup = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

    // Creating an order with 0 active processes sets stageKey = 'unassigned' cleanly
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
    expect(createdRes.status).toBe(201);
    const created = SalesOrderDetailDtoSchema.parse(
      ((await createdRes.json()) as { data: unknown }).data,
    );
    expect(created.stageKey).toBe('unassigned');

    // Filter list
    const listFiltered = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?status=active&search=SNL', { auth: admin }),
      emptyCtx,
    );
    expect(listFiltered.status).toBe(200);
    expect(
      z.array(RecentOrderDtoSchema).parse(((await listFiltered.json()) as { data: unknown }).data),
    ).toHaveLength(1);

    // Unknown process stage returns 404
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
    ).toBe(404);

    // Stale version rejected with 409; valid update succeeds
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

    const editRes = await orderPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { qtyNos: 25000, version: created.version },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(editRes.status).toBe(200);
    expect(
      SalesOrderDetailDtoSchema.parse(((await editRes.json()) as { data: unknown }).data).amount,
    ).toBe(300000);

    // Cancel order & block duplicate cancel
    const cancelRes = await orderCancelPost(
      makeReq(`http://127.0.0.1:3001/api/orders/${created.id}/cancel`, {
        method: 'POST',
        auth: admin,
        body: { reason: 'Deferred' },
      }),
      { params: Promise.resolve({ id: created.id }) },
    );
    expect(cancelRes.status).toBe(200);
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

    // Inactive product rejected
    await ProductModel.updateOne({ _id: drySyrup.id }, { $set: { status: 'inactive' } });
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: admin,
            body: {
              plant: 'Beta',
              productType: 'Dry Syrup',
              orderDate: '2026-12-10',
              partyName: 'Blocked',
              productId: drySyrup.id,
              qtyNos: 1000,
              shelfLifeMonths: 36,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);

    // Ensure seeded non-admin role cannot access rate fields on create
    const viewerRole = await RoleModel.create({
      key: 'limited_creator',
      name: 'Limited Creator',
      description: 'No rate permission',
      isSystem: false,
      permissions: ['orders:read', 'orders:create'],
    });
    const qcUser = await UserModel.findOne({ email: 'rajesh.mehta@sanolet.com' });
    qcUser!.roleId = viewerRole._id;
    await qcUser!.save();
    invalidatePermissionCache();
    const limited = await loginAs('rajesh.mehta@sanolet.com', 'QcPassword1!');
    expect(
      (
        await ordersPost(
          makeReq('http://127.0.0.1:3001/api/orders', {
            method: 'POST',
            auth: limited,
            body: {
              plant: 'Beta',
              productType: 'Dry Syrup',
              orderDate: '2026-12-10',
              partyName: 'Rate Attempt',
              productId: drySyrup.id,
              qtyNos: 1000,
              shelfLifeMonths: 36,
              rate: 10,
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(403);
  });
});
