import {
  DashboardSummaryDtoSchema,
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
import { GET as dashboardGet } from '../../app/api/dashboard/summary/route';
import { POST as loginPost } from '../../app/api/auth/login/route';
import { POST as stagesPost } from '../../app/api/stages/route';
import { DELETE as stageDelete, PATCH as stagePatch } from '../../app/api/stages/[id]/route';
import { GET as ordersGet, POST as ordersPost } from '../../app/api/orders/route';
import { GET as nextOrderNoGet } from '../../app/api/orders/next-number/route';
import { GET as orderGet, PATCH as orderPatch } from '../../app/api/orders/[id]/route';
import { POST as orderCancelPost } from '../../app/api/orders/[id]/cancel/route';
import { PATCH as orderProcessFlowPatch } from '../../app/api/orders/[id]/process-flow/route';
import { PATCH as orderStageSlaPatch } from '../../app/api/orders/[id]/stage-sla/route';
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
const processFlowMigration =
  require('../../migrations/20261218000004-per-order-process-flow.cjs') as {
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
    await processFlowMigration.up(db);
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

  it('supports distinct per-order process flows, true parallel execution, active-order flow editing, and guards', async () => {
    const admin = await loginAs('admin@sanolet.com', 'AdminPassword1!');
    await setupDynamicProcesses(admin);
    const qc = await loginAs('rajesh.mehta@sanolet.com', 'QcPassword1!');

    // Give PPMC orders:update within Beta plant and create an order:update custom role for General
    await RoleModel.updateOne(
      { key: 'ppmc' },
      { $addToSet: { permissions: { $each: ['orders:read', 'orders:create', 'orders:update'] } } },
    );
    await RoleModel.updateOne(
      { key: 'qc' },
      { $addToSet: { permissions: { $each: ['orders:create', 'orders:update'] } } },
    );
    invalidatePermissionCache();
    const qcUpdater = await loginAs('rajesh.mehta@sanolet.com', 'QcPassword1!');
    const ppmcUpdater = await loginAs('vikram.shah@sanolet.com', 'PpmcPassword1!');

    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General&productType=Tablet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const wellmet = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

    // Order A: True Parallel Step 1 (intake_review 7d + quality_release 2d) -> Step 2 (final_dispatch)
    const orderARes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: admin,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'Parallel Pharma Co',
          productId: wellmet.id,
          qtyBox: 1000,
          qtyStrip: 10000,
          qtyNos: 100000,
          shelfLifeMonths: 36,
          processFlow: [
            {
              stageKey: 'intake_review',
              isParallel: true,
              parallelGroupId: 'grp-1',
              targetDays: 7,
            },
            {
              stageKey: 'quality_release',
              isParallel: true,
              parallelGroupId: 'grp-1',
              targetDays: 2,
            },
            { stageKey: 'final_dispatch', isParallel: false, targetDays: null },
          ],
        },
      }),
      emptyCtx,
    );
    expect(orderARes.status).toBe(201);
    const orderA = SalesOrderDetailDtoSchema.parse(
      ((await orderARes.json()) as { data: unknown }).data,
    );
    expect(orderA.processFlow).toHaveLength(3);
    expect(orderA.activeStageKeys).toEqual(['intake_review', 'quality_release']);
    expect(orderA.stageStatuses.intake_review).toBe('in_progress');
    expect(orderA.stageStatuses.quality_release).toBe('in_progress');
    expect(orderA.stageStatuses.final_dispatch).toBe('upcoming');
    // Tightest SLA between intake_review (7d) and quality_release (2d) is quality_release
    expect(orderA.stageKey).toBe('quality_release');
    expect(orderA.stageCompletionDays).toBe(2);

    // Order B: Custom order skipping quality_release -> [intake_review -> final_dispatch] (orders:create role allowed!)
    const orderBRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: qcUpdater,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'Direct Skip Exports',
          productId: wellmet.id,
          qtyBox: 500,
          qtyStrip: 5000,
          qtyNos: 50000,
          shelfLifeMonths: 24,
          processFlow: [
            { stageKey: 'intake_review', isParallel: false, targetDays: 4 },
            { stageKey: 'final_dispatch', isParallel: false, targetDays: null },
          ],
        },
      }),
      emptyCtx,
    );
    expect(orderBRes.status).toBe(201);
    const orderB = SalesOrderDetailDtoSchema.parse(
      ((await orderBRes.json()) as { data: unknown }).data,
    );
    expect(orderB.processFlow.map((s) => s.stageKey)).toEqual(['intake_review', 'final_dispatch']);
    // QC role only has quality_release perms, which was excluded from Order B -> 0 accessible stages on Order B
    expect(orderB.accessibleStageKeys).toEqual([]);

    // Cannot update skipped quality_release on Order B (409)
    expect(
      (
        await orderStagePatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/stages/quality_release`, {
            method: 'PATCH',
            auth: admin,
            body: { mode: 'draft', data: {} },
          }),
          { params: Promise.resolve({ id: orderB.id, stageKey: 'quality_release' }) },
        )
      ).status,
    ).toBe(409);

    // Stage list filter ?stage=intake_review includes BOTH Order A (parallel) and Order B
    const filterIntakeRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?stage=intake_review', { auth: admin }),
      emptyCtx,
    );
    expect(filterIntakeRes.status).toBe(200);
    const intakeOrders = z
      .array(RecentOrderDtoSchema)
      .parse(((await filterIntakeRes.json()) as { data: unknown }).data);
    expect(intakeOrders.map((o) => o.id).sort()).toEqual([orderA.id, orderB.id].sort());

    // Dashboard $facet aggregation unwinds activeStageKeys for parallel Order A + Order B
    const dashParallelRes = await dashboardGet(
      makeReq('http://127.0.0.1:3001/api/dashboard/summary?plant=General&stage=intake_review', {
        auth: admin,
      }),
      emptyCtx,
    );
    expect(dashParallelRes.status).toBe(200);
    const dashParallel = DashboardSummaryDtoSchema.parse(
      ((await dashParallelRes.json()) as { data: unknown }).data,
    );
    expect(dashParallel.pipelineCounts.find((s) => s.key === 'intake_review')?.pendingCount).toBe(
      2,
    );
    expect(dashParallel.pipelineCounts.find((s) => s.key === 'quality_release')?.pendingCount).toBe(
      1,
    );
    expect(dashParallel.recentOrders).toHaveLength(2);

    // Updating SLA days syncs custom step targetDays on order.processFlow
    const slaSyncRes = await orderStageSlaPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/stage-sla`, {
        method: 'PATCH',
        auth: admin,
        body: { stageCompletionDays: 10 },
      }),
      { params: Promise.resolve({ id: orderB.id }) },
    );
    expect(slaSyncRes.status).toBe(200);
    expect(
      RecentOrderDtoSchema.parse(((await slaSyncRes.json()) as { data: unknown }).data)
        .stageCompletionDays,
    ).toBe(10);

    // Reload Order B version after SLA bump doesn't change version (note updateStageSla kept version), fetch current B
    const orderBAfterSla = SalesOrderDetailDtoSchema.parse(
      (
        (await (
          await orderGet(
            makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}`, { auth: admin }),
            {
              params: Promise.resolve({ id: orderB.id }),
            },
          )
        ).json()) as { data: unknown }
      ).data,
    );
    expect(orderBAfterSla.processFlow.find((s) => s.stageKey === 'intake_review')?.targetDays).toBe(
      10,
    );

    // Completing quality_release on Order A does NOT advance to final_dispatch while intake_review is pending!
    const afterQcCompleteRes = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderA.id}/stages/quality_release`, {
        method: 'PATCH',
        auth: qc,
        body: { mode: 'complete', data: { receive_date: '2026-12-16', qc_note: 'Done' } },
      }),
      { params: Promise.resolve({ id: orderA.id, stageKey: 'quality_release' }) },
    );
    expect(afterQcCompleteRes.status).toBe(200);
    const afterQcComplete = SalesOrderDetailDtoSchema.parse(
      ((await afterQcCompleteRes.json()) as { data: unknown }).data,
    );
    expect(afterQcComplete.stageStatuses.quality_release).toBe('completed');
    expect(afterQcComplete.stageStatuses.intake_review).toBe('in_progress');
    expect(afterQcComplete.stageStatuses.final_dispatch).toBe('upcoming');
    expect(afterQcComplete.activeStageKeys).toEqual(['intake_review']);

    // Completing intake_review NOW advances Step 1 -> Step 2 (final_dispatch)!
    const afterIntakeCompleteRes = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderA.id}/stages/intake_review`, {
        method: 'PATCH',
        auth: admin,
        body: {
          mode: 'complete',
          data: {
            reviewer: 'Arvind',
            batch_kg: 100,
            decision: 'Approve',
            docs: ['COA'],
            review_date: '2026-12-16',
            urgent: false,
          },
        },
      }),
      { params: Promise.resolve({ id: orderA.id, stageKey: 'intake_review' }) },
    );
    expect(afterIntakeCompleteRes.status).toBe(200);
    const afterBoth = SalesOrderDetailDtoSchema.parse(
      ((await afterIntakeCompleteRes.json()) as { data: unknown }).data,
    );
    expect(afterBoth.activeStageKeys).toEqual(['final_dispatch']);
    expect(afterBoth.stageStatuses.final_dispatch).toBe('in_progress');

    // Cross-plant PPMC cannot edit Order B's process flow (403 IDOR)
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
            method: 'PATCH',
            auth: ppmcUpdater,
            body: {
              processFlow: [{ stageKey: 'intake_review', isParallel: false }],
              version: orderB.version,
            },
          }),
          { params: Promise.resolve({ id: orderB.id }) },
        )
      ).status,
    ).toBe(403);

    // Order A has completed intake_review & quality_release -> cannot remove completed stage (409)
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderA.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [{ stageKey: 'final_dispatch', isParallel: false }],
              version: afterBoth.version,
            },
          }),
          { params: Promise.resolve({ id: orderA.id }) },
        )
      ).status,
    ).toBe(409);

    // Order B has untouched intake_review -> qcUpdater (orders:update) CAN swap in quality_release instead and adjust SLA
    const editOrderBFlowRes = await orderProcessFlowPatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
        method: 'PATCH',
        auth: qcUpdater,
        body: {
          processFlow: [
            { stageKey: 'quality_release', isParallel: false, targetDays: 9 },
            { stageKey: 'final_dispatch', isParallel: false, targetDays: null },
          ],
          version: orderB.version,
        },
      }),
      { params: Promise.resolve({ id: orderB.id }) },
    );
    expect(editOrderBFlowRes.status).toBe(200);
    const editedB = SalesOrderDetailDtoSchema.parse(
      ((await editOrderBFlowRes.json()) as { data: unknown }).data,
    );
    expect(editedB.processFlow.map((s) => s.stageKey)).toEqual([
      'quality_release',
      'final_dispatch',
    ]);
    expect(editedB.activeStageKeys).toEqual(['quality_release']);
    expect(editedB.stageCompletionDays).toBe(9);
    expect(editedB.accessibleStageKeys).toEqual(['quality_release']);

    // Stale version on process flow edit rejected (409)
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [{ stageKey: 'quality_release', isParallel: false }],
              version: 0,
            },
          }),
          { params: Promise.resolve({ id: orderB.id }) },
        )
      ).status,
    ).toBe(409);

    // Saving draft on quality_release protects it from accidental removal
    await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/stages/quality_release`, {
        method: 'PATCH',
        auth: qcUpdater,
        body: { mode: 'draft', data: { qc_note: 'Started' } },
      }),
      { params: Promise.resolve({ id: orderB.id, stageKey: 'quality_release' }) },
    );
    const latestB = SalesOrderDetailDtoSchema.parse(
      (
        (await (
          await orderGet(
            makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}`, { auth: admin }),
            {
              params: Promise.resolve({ id: orderB.id }),
            },
          )
        ).json()) as { data: unknown }
      ).data,
    );
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [{ stageKey: 'final_dispatch', isParallel: false }],
              version: latestB.version,
            },
          }),
          { params: Promise.resolve({ id: orderB.id }) },
        )
      ).status,
    ).toBe(409);

    // Create validation guards on custom processFlow: empty when global exists (400), terminal before non-terminal (400), unknown (404), archived (409)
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
              partyName: 'Empty Flow Check',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 24,
              processFlow: [],
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);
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
              partyName: 'Terminal Order Check',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 24,
              processFlow: [
                { stageKey: 'final_dispatch', isParallel: false },
                { stageKey: 'intake_review', isParallel: false },
              ],
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(400);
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
              partyName: 'Missing Stage Check',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 24,
              processFlow: [{ stageKey: 'no_such_step', isParallel: false }],
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(404);

    // Moving a completed stage behind an incomplete stage returns 409; missing order returns 404
    const completeIntakeB = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/stages/quality_release`, {
        method: 'PATCH',
        auth: qcUpdater,
        body: { mode: 'complete', data: { receive_date: '2026-12-17' } },
      }),
      { params: Promise.resolve({ id: orderB.id, stageKey: 'quality_release' }) },
    );
    expect(completeIntakeB.status).toBe(200);
    const completedStepB = SalesOrderDetailDtoSchema.parse(
      ((await completeIntakeB.json()) as { data: unknown }).data,
    );
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [
                { stageKey: 'intake_review', isParallel: false },
                { stageKey: 'quality_release', isParallel: false },
                { stageKey: 'final_dispatch', isParallel: false },
              ],
              version: completedStepB.version,
            },
          }),
          { params: Promise.resolve({ id: orderB.id }) },
        )
      ).status,
    ).toBe(409);

    // Pairing an already completed stage with an incomplete stage at the same sequence also returns 409
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderB.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [
                { stageKey: 'quality_release', isParallel: true, parallelGroupId: 'bad-pair' },
                { stageKey: 'intake_review', isParallel: true, parallelGroupId: 'bad-pair' },
                { stageKey: 'final_dispatch', isParallel: false },
              ],
              version: completedStepB.version,
            },
          }),
          { params: Promise.resolve({ id: orderB.id }) },
        )
      ).status,
    ).toBe(409);

    expect(
      (
        await orderProcessFlowPatch(
          makeReq('http://127.0.0.1:3001/api/orders/507f1f77bcf86cd799439099/process-flow', {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [{ stageKey: 'intake_review', isParallel: false }],
              version: 0,
            },
          }),
          { params: Promise.resolve({ id: '507f1f77bcf86cd799439099' }) },
        )
      ).status,
    ).toBe(404);

    // Archiving a global process blocks creating new orders with it (409) & referencing upcoming stage blocks delete (409 STAGE_IN_USE)
    const allStagesList = completedStepB.processFlow;
    expect(allStagesList.length).toBeGreaterThan(0);
    const stagesBeforeArch = await import('../../app/api/stages/route').then((m) =>
      m.GET(makeReq('http://127.0.0.1:3001/api/stages', { auth: admin }), emptyCtx),
    );
    const stageDtos = z
      .array(StageDefinitionDtoSchema)
      .parse(((await stagesBeforeArch.json()) as { data: unknown }).data);
    const intakeGlobal = stageDtos.find((s) => s.key === 'intake_review')!;
    const dispatchGlobal = stageDtos.find((s) => s.key === 'final_dispatch')!;

    // Dispatched stage referenced inside Order B's upcoming processFlow -> hard delete blocked (409 STAGE_IN_USE)
    expect(
      (
        await stageDelete(
          makeReq(`http://127.0.0.1:3001/api/stages/${dispatchGlobal.id}`, {
            method: 'DELETE',
            auth: admin,
          }),
          { params: Promise.resolve({ id: dispatchGlobal.id }) },
        )
      ).status,
    ).toBe(409);

    await stagePatch(
      makeReq(`http://127.0.0.1:3001/api/stages/${intakeGlobal.id}`, {
        method: 'PATCH',
        auth: admin,
        body: { isActive: false, version: intakeGlobal.version },
      }),
      { params: Promise.resolve({ id: intakeGlobal.id }) },
    );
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
              partyName: 'Archived Stage Check',
              productId: wellmet.id,
              qtyBox: 100,
              qtyStrip: 1000,
              qtyNos: 10000,
              shelfLifeMonths: 24,
              processFlow: [{ stageKey: 'intake_review', isParallel: false }],
            },
          }),
          emptyCtx,
        )
      ).status,
    ).toBe(409);

    // Dispatched order blocks process flow edits (409)
    await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderA.id}/stages/final_dispatch`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'complete', data: { lr_no: 'LR-100' } },
      }),
      { params: Promise.resolve({ id: orderA.id, stageKey: 'final_dispatch' }) },
    );
    expect(
      (
        await orderProcessFlowPatch(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderA.id}/process-flow`, {
            method: 'PATCH',
            auth: admin,
            body: {
              processFlow: [{ stageKey: 'final_dispatch', isParallel: false }],
              version: afterBoth.version + 1,
            },
          }),
          { params: Promise.resolve({ id: orderA.id }) },
        )
      ).status,
    ).toBe(409);
  });

  it('supports 3-way parallel per-order execution and scopes dynamic process-only roles without orders:read or dashboard:read', async () => {
    const admin = await loginAs('admin@sanolet.com', 'AdminPassword1!');
    await setupDynamicProcesses(admin);

    // Create a 3rd dynamic step so we can run 3 concurrent processes per order
    const stepPack = await stagesPost(
      makeReq('http://127.0.0.1:3001/api/stages', {
        method: 'POST',
        auth: admin,
        body: {
          label: 'Packing Prep',
          description: 'Secondary packing check',
          colorToken: 'indigo',
          targetDays: 4,
          isTerminal: false,
          showInSidebar: true,
          fields: [{ key: 'box_ok', label: 'Boxes OK', type: 'boolean', required: true }],
        },
      }),
      emptyCtx,
    );
    expect(stepPack.status).toBe(201);

    // Create a dynamic process-only role holding ONLY quality_release:update (NO :read, NO orders:read, NO dashboard:read!)
    const qualityOpRole = await RoleModel.create({
      key: 'quality_operator',
      name: 'Quality Operator',
      description: 'Dynamic process-only role',
      isSystem: false,
      permissions: ['quality_release:update'],
    });
    const qcUser = await UserModel.findOne({ email: 'rajesh.mehta@sanolet.com' });
    qcUser!.roleId = qualityOpRole._id;
    qcUser!.plantScope = 'General';
    await qcUser!.save();
    invalidatePermissionCache();
    const qualityOp = await loginAs('rajesh.mehta@sanolet.com', 'QcPassword1!');

    const prodRes = await productsGet(
      makeReq('http://127.0.0.1:3001/api/products?plant=General&productType=Tablet', {
        auth: admin,
      }),
      emptyCtx,
    );
    const wellmet = z
      .array(ProductBrandDtoSchema)
      .parse(((await prodRes.json()) as { data: unknown }).data)[0]!;

    // Order C: 3-way parallel (intake_review || quality_release || packing_prep) -> final_dispatch
    const orderCRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: admin,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'Tri-Parallel Exports',
          productId: wellmet.id,
          qtyBox: 100,
          qtyStrip: 1000,
          qtyNos: 10000,
          shelfLifeMonths: 36,
          processFlow: [
            {
              stageKey: 'intake_review',
              isParallel: true,
              parallelGroupId: 'tri-grp',
              targetDays: 5,
            },
            {
              stageKey: 'quality_release',
              isParallel: true,
              parallelGroupId: 'tri-grp',
              targetDays: 2,
            },
            {
              stageKey: 'packing_prep',
              isParallel: true,
              parallelGroupId: 'tri-grp',
              targetDays: 4,
            },
            { stageKey: 'final_dispatch', isParallel: false, targetDays: null },
          ],
        },
      }),
      emptyCtx,
    );
    expect(orderCRes.status).toBe(201);
    const orderC = SalesOrderDetailDtoSchema.parse(
      ((await orderCRes.json()) as { data: unknown }).data,
    );
    expect(orderC.activeStageKeys).toEqual(['intake_review', 'quality_release', 'packing_prep']);

    // Order D: omits quality_release completely
    const orderDRes = await ordersPost(
      makeReq('http://127.0.0.1:3001/api/orders', {
        method: 'POST',
        auth: admin,
        body: {
          plant: 'General',
          productType: 'Tablet',
          orderDate: '2026-12-15',
          partyName: 'Excluded From Quality',
          productId: wellmet.id,
          qtyBox: 50,
          qtyStrip: 500,
          qtyNos: 5000,
          shelfLifeMonths: 24,
          processFlow: [
            { stageKey: 'intake_review', isParallel: false, targetDays: 3 },
            { stageKey: 'final_dispatch', isParallel: false, targetDays: null },
          ],
        },
      }),
      emptyCtx,
    );
    expect(orderDRes.status).toBe(201);
    const orderD = SalesOrderDetailDtoSchema.parse(
      ((await orderDRes.json()) as { data: unknown }).data,
    );

    // Dynamic process-only user with ONLY quality_release:update:
    // - Allowed on GET /api/orders (scoped ONLY to orders containing quality_release!)
    const scopedListRes = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders', { auth: qualityOp }),
      emptyCtx,
    );
    expect(scopedListRes.status).toBe(200);
    const scopedList = z
      .array(RecentOrderDtoSchema)
      .parse(((await scopedListRes.json()) as { data: unknown }).data);
    expect(scopedList.map((o) => o.id)).toEqual([orderC.id]);

    // - Forbidden when filtering for an unpermitted stage (403)
    const forbiddenStageList = await ordersGet(
      makeReq('http://127.0.0.1:3001/api/orders?stage=intake_review', { auth: qualityOp }),
      emptyCtx,
    );
    expect(forbiddenStageList.status).toBe(403);

    // - Allowed on Order C detail and stage update; Forbidden (403) on Order D detail & comment (IDOR block!)
    const allowedDetailRes = await orderGet(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderC.id}`, { auth: qualityOp }),
      { params: Promise.resolve({ id: orderC.id }) },
    );
    expect(allowedDetailRes.status).toBe(200);
    const allowedDetail = SalesOrderDetailDtoSchema.parse(
      ((await allowedDetailRes.json()) as { data: unknown }).data,
    );
    expect(allowedDetail.accessibleStageKeys).toEqual(['quality_release']);
    expect(allowedDetail.editableStageKeys).toEqual(['quality_release']);

    expect(
      (
        await orderGet(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderD.id}`, { auth: qualityOp }),
          { params: Promise.resolve({ id: orderD.id }) },
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await orderCommentPost(
          makeReq(`http://127.0.0.1:3001/api/orders/${orderD.id}/comments`, {
            method: 'POST',
            auth: qualityOp,
            body: { body: 'Unauthorized probe' },
          }),
          { params: Promise.resolve({ id: orderD.id }) },
        )
      ).status,
    ).toBe(403);

    // Complete all 3 parallel steps sequentially -> only advances to final_dispatch after 3rd finishes!
    const done1 = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderC.id}/stages/quality_release`, {
        method: 'PATCH',
        auth: qualityOp,
        body: { mode: 'complete', data: { receive_date: '2026-12-16' } },
      }),
      { params: Promise.resolve({ id: orderC.id, stageKey: 'quality_release' }) },
    );
    expect(done1.status).toBe(200);

    const done2 = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderC.id}/stages/packing_prep`, {
        method: 'PATCH',
        auth: admin,
        body: { mode: 'complete', data: { box_ok: true } },
      }),
      { params: Promise.resolve({ id: orderC.id, stageKey: 'packing_prep' }) },
    );
    expect(done2.status).toBe(200);
    const midC = SalesOrderDetailDtoSchema.parse(((await done2.json()) as { data: unknown }).data);
    expect(midC.activeStageKeys).toEqual(['intake_review']);
    expect(midC.stageStatuses.final_dispatch).toBe('upcoming');

    const done3 = await orderStagePatch(
      makeReq(`http://127.0.0.1:3001/api/orders/${orderC.id}/stages/intake_review`, {
        method: 'PATCH',
        auth: admin,
        body: {
          mode: 'complete',
          data: {
            reviewer: 'Arvind',
            batch_kg: 50,
            decision: 'Approve',
            docs: ['COA'],
            review_date: '2026-12-16',
            urgent: false,
          },
        },
      }),
      { params: Promise.resolve({ id: orderC.id, stageKey: 'intake_review' }) },
    );
    expect(done3.status).toBe(200);
    const finalC = SalesOrderDetailDtoSchema.parse(
      ((await done3.json()) as { data: unknown }).data,
    );
    expect(finalC.activeStageKeys).toEqual(['final_dispatch']);
  });
});
