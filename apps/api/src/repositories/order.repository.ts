import {
  type OrderBadgeDto,
  type OrderBrandSnapshot,
  type OrderCommentDto,
  type OrderHistoryAction,
  type OrderHistoryEntryDto,
  type OrderProcessStepDto,
  type OrderStatus,
  type Plant,
  type ProcessFieldDefinition,
  type ProductType,
  type QaStatus,
  type RecentOrderDto,
  type SalesOrderDetailDto,
  type ShelfLifeMonths,
  type StageColorToken,
  type StageStatusValue,
  buildDefaultOrderProcessFlow,
  computeStageSlaStatus,
  formatOrderQtyDisplay,
  getProcessReadPermission,
  getProcessUpdatePermission,
  hasPermission,
  normalizeOrderProcessSteps,
  PERMISSIONS,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { sanitizePackagingOptions } from './product.repository';
import { ProcessFieldSubSchema, type StageDefinitionDoc, toStageDto } from './stage.repository';

export interface OrderProcessStepDoc {
  stageKey: string;
  label: string;
  description: string;
  sequence: number;
  displayOrder: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  isTerminal: boolean;
  colorToken: StageColorToken;
  targetDays: number | null;
  fields: ProcessFieldDefinition[];
  startedAt: Date | null;
  completedAt: Date | null;
}

export interface OrderHistoryDoc {
  _id: Types.ObjectId;
  action: OrderHistoryAction;
  summary: string;
  actorName: string;
  actorEmail: string;
  stageKey: string | null;
  timestamp: Date;
}

export interface OrderCommentDoc {
  _id: Types.ObjectId;
  body: string;
  authorId: Types.ObjectId;
  authorName: string;
  authorEmail: string;
  createdAt: Date;
}

export interface OrderDoc {
  _id: Types.ObjectId;
  orderNo: string;
  party: string;
  brand: string;
  plant: Plant;
  productType?: ProductType;
  productId?: Types.ObjectId | null;
  brandSnapshot?: OrderBrandSnapshot | null;
  qtyBox?: number | null;
  qtyStrip?: number | null;
  qtyNos?: number | null;
  printedFoilKg?: number | null;
  baseFoilKg?: number | null;
  shelfLifeMonths?: ShelfLifeMonths | null;
  mfgCode?: string | null;
  mrp?: string | null;
  rate?: number | null;
  amount?: number | null;
  remarks?: string | null;
  cancelReason?: string | null;
  stageKey: string;
  activeStageKeys?: string[];
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
  processFlow?: OrderProcessStepDoc[];
  stageStatuses?: Record<string, StageStatusValue>;
  stageData?: Record<string, Record<string, unknown>>;
  history?: OrderHistoryDoc[];
  comments?: OrderCommentDoc[];
  version?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const OrderProcessStepSubSchema = new Schema<OrderProcessStepDoc>(
  {
    stageKey: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    sequence: { type: Number, required: true },
    displayOrder: { type: Number, required: true },
    isParallel: { type: Boolean, default: false },
    parallelGroupId: { type: String, default: null },
    isTerminal: { type: Boolean, default: false },
    colorToken: { type: String, required: true },
    targetDays: { type: Number, default: null },
    fields: { type: [ProcessFieldSubSchema], default: [] },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const OrderHistorySubSchema = new Schema<OrderHistoryDoc>(
  {
    action: {
      type: String,
      enum: [
        'order_created',
        'order_updated',
        'order_cancelled',
        'order_sla_updated',
        'process_flow_updated',
        'stage_draft_saved',
        'stage_completed',
        'comment_added',
      ],
      required: true,
    },
    summary: { type: String, required: true },
    actorName: { type: String, required: true },
    actorEmail: { type: String, required: true },
    stageKey: { type: String, default: null },
    timestamp: { type: Date, default: () => new Date() },
  },
  { _id: true },
);

const OrderCommentSubSchema = new Schema<OrderCommentDoc>(
  {
    body: { type: String, required: true, trim: true },
    authorId: { type: Schema.Types.ObjectId, required: true },
    authorName: { type: String, required: true },
    authorEmail: { type: String, required: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: true },
);

const OrderSchema = new Schema<OrderDoc>(
  {
    orderNo: { type: String, required: true, trim: true },
    party: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    plant: { type: String, enum: ['Beta', 'General'], required: true },
    productType: {
      type: String,
      enum: ['Tablet', 'Capsule', 'Dry Syrup', 'Liquid', 'External'],
      required: false,
    },
    productId: { type: Schema.Types.ObjectId, default: null },
    brandSnapshot: { type: Schema.Types.Mixed, default: null },
    qtyBox: { type: Number, default: null },
    qtyStrip: { type: Number, default: null },
    qtyNos: { type: Number, default: null },
    printedFoilKg: { type: Number, default: null },
    baseFoilKg: { type: Number, default: null },
    shelfLifeMonths: { type: Number, default: null },
    mfgCode: { type: String, default: null },
    mrp: { type: String, default: null },
    rate: { type: Number, default: null },
    amount: { type: Number, default: null },
    remarks: { type: String, default: null },
    cancelReason: { type: String, default: null },
    stageKey: { type: String, required: true, trim: true, lowercase: true },
    activeStageKeys: { type: [String], default: undefined },
    status: { type: String, enum: ['ACTIVE', 'DISPATCHED', 'CANCELLED'], required: true },
    qaStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'NOT_APPLICABLE'],
      default: 'NOT_APPLICABLE',
    },
    orderDate: { type: Date, required: true },
    stageStartedAt: { type: Date, required: true, default: () => new Date() },
    stageCompletionDays: { type: Number, default: null },
    processFlow: { type: [OrderProcessStepSubSchema], default: undefined },
    stageStatuses: { type: Schema.Types.Mixed, default: {} },
    stageData: { type: Schema.Types.Mixed, default: {} },
    history: { type: [OrderHistorySubSchema], default: [] },
    comments: { type: [OrderCommentSubSchema], default: [] },
    version: { type: Number, default: 0 },
  },
  { collection: 'orders', versionKey: false, timestamps: true },
);

export const OrderModel: Model<OrderDoc> =
  (mongoose.models.Order as Model<OrderDoc> | undefined) ??
  mongoose.model<OrderDoc>('Order', OrderSchema);

export interface DashboardFacetResult {
  kpis: Array<{ _id: null; total: number; active: number; dispatched: number; cancelled: number }>;
  stageCounts: Array<{ _id: string; count: number }>;
  activeSlaRows: Array<{
    stageKey: string;
    activeStageKeys?: string[];
    stageStartedAt?: Date;
    stageCompletionDays?: number | null;
    processFlow?: OrderProcessStepDoc[];
  }>;
  recentOrders: OrderDoc[];
}

export function resolveOrderProcessFlow(
  order: Pick<OrderDoc, 'stageKey' | 'processFlow'>,
  allStages: readonly StageDefinitionDoc[],
): OrderProcessStepDto[] {
  const globalByKey = new Map(allStages.map((s) => [s.key, s]));
  if (order.processFlow && order.processFlow.length > 0) {
    const mapped = [...order.processFlow]
      .sort((a, b) => a.displayOrder - b.displayOrder || a.sequence - b.sequence)
      .map((step) => {
        const globalDoc = globalByKey.get(step.stageKey);
        return {
          stageKey: step.stageKey,
          label: step.label,
          description: step.description ?? '',
          sequence: step.sequence,
          displayOrder: step.displayOrder,
          isParallel: Boolean(step.isParallel),
          parallelGroupId: step.parallelGroupId ?? null,
          isTerminal: Boolean(step.isTerminal),
          isActive: globalDoc ? globalDoc.isActive : true,
          colorToken: step.colorToken,
          targetDays: step.targetDays ?? null,
          fields: (step.fields ?? []).map((field) => ({
            key: field.key,
            label: field.label,
            type: field.type,
            required: Boolean(field.required),
            ...(field.placeholder ? { placeholder: field.placeholder } : {}),
            ...(field.helpText ? { helpText: field.helpText } : {}),
            options: [...(field.options ?? [])],
          })),
          startedAt: step.startedAt ? new Date(step.startedAt).toISOString() : null,
          completedAt: step.completedAt ? new Date(step.completedAt).toISOString() : null,
        };
      });
    return normalizeOrderProcessSteps(mapped);
  }
  if (order.stageKey === 'unassigned') {
    return [];
  }
  return buildDefaultOrderProcessFlow(allStages.map((doc) => toStageDto(doc)));
}

export function toOrderProcessStepDocs(
  steps: readonly OrderProcessStepDto[],
): OrderProcessStepDoc[] {
  return steps.map((step) => ({
    stageKey: step.stageKey,
    label: step.label,
    description: step.description ?? '',
    sequence: step.sequence,
    displayOrder: step.displayOrder,
    isParallel: step.isParallel,
    parallelGroupId: step.parallelGroupId ?? null,
    isTerminal: step.isTerminal,
    colorToken: step.colorToken,
    targetDays: step.isTerminal ? null : (step.targetDays ?? null),
    fields: step.fields ?? [],
    startedAt: step.startedAt ? new Date(step.startedAt) : null,
    completedAt: step.completedAt ? new Date(step.completedAt) : null,
  }));
}

type StageSummaryLookup =
  | Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'>
  | ReadonlyMap<string, Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'>>;

function lookupStageMeta(
  order: Pick<OrderDoc, 'processFlow'>,
  stageLookup: StageSummaryLookup | undefined,
  stageKey: string,
): Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'> | undefined {
  const flowStep = order.processFlow?.find((s) => s.stageKey === stageKey);
  if (flowStep) {
    return {
      key: flowStep.stageKey,
      label: flowStep.label,
      colorToken: flowStep.colorToken,
      targetDays: flowStep.targetDays,
    };
  }
  if (!stageLookup) return undefined;
  if ('get' in stageLookup) {
    return stageLookup.get(stageKey);
  }
  return stageLookup.key === stageKey ? stageLookup : undefined;
}

export function mapOrderDocToDto(
  order: OrderDoc,
  stageLookup?: StageSummaryLookup,
): RecentOrderDto {
  const activeKeys =
    order.status === 'ACTIVE' && order.stageKey !== 'unassigned'
      ? Array.from(
          new Set(
            order.activeStageKeys && order.activeStageKeys.length > 0
              ? order.activeStageKeys
              : [order.stageKey],
          ),
        )
      : [];

  const primaryStage = lookupStageMeta(order, stageLookup, order.stageKey);
  const badges: OrderBadgeDto[] = [];
  if (order.status === 'CANCELLED') {
    badges.push({ label: 'Cancelled', tone: 'danger' });
  } else if (order.status === 'DISPATCHED') {
    badges.push({ label: primaryStage?.label ?? 'Dispatched', tone: 'success' });
  } else if (order.stageKey === 'unassigned') {
    badges.push({ label: 'No Process Assigned', tone: 'neutral' });
  } else {
    for (const activeKey of activeKeys) {
      const meta = lookupStageMeta(order, stageLookup, activeKey);
      badges.push({ label: meta?.label ?? activeKey, tone: 'primary' });
    }
  }
  if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
    badges.push({ label: 'QA Pending', tone: 'warning' });
  }

  const startedAt = order.stageStartedAt ?? order.orderDate;
  const effectiveDays = order.stageCompletionDays ?? primaryStage?.targetDays ?? null;
  const sla = computeStageSlaStatus(startedAt, effectiveDays, order.status);
  const qtyDisplay =
    order.qtyNos && order.qtyNos > 0
      ? formatOrderQtyDisplay({
          productType: order.productType ?? null,
          qtyBox: order.qtyBox ?? null,
          qtyStrip: order.qtyStrip ?? null,
          qtyNos: order.qtyNos,
        })
      : undefined;

  return {
    id: order._id.toHexString(),
    orderNo: order.orderNo,
    party: order.party,
    brand: order.brand,
    plant: order.plant,
    productType: order.productType,
    qtyBox: order.qtyBox ?? null,
    qtyStrip: order.qtyStrip ?? null,
    qtyNos: order.qtyNos ?? null,
    qtyDisplay,
    stageKey: order.stageKey,
    stageLabel:
      order.status === 'CANCELLED'
        ? 'Cancelled'
        : order.stageKey === 'unassigned'
          ? 'Unassigned'
          : (primaryStage?.label ?? order.stageKey),
    stageColorToken: primaryStage?.colorToken ?? 'slate',
    activeStageKeys: activeKeys,
    ...(order.processFlow ? { processStepCount: order.processFlow.length } : {}),
    status: order.status,
    qaStatus: order.qaStatus,
    orderDate: order.orderDate.toISOString().slice(0, 10),
    stageStartedAt: startedAt.toISOString(),
    stageCompletionDays: effectiveDays,
    stageDueAt: sla.dueAt,
    slaState: sla.state,
    daysRemaining: sla.daysRemaining,
    overdueDays: sla.overdueDays,
    slaLabel: sla.badgeLabel,
    badges,
  };
}

/**
 * Maps an OrderDoc to SalesOrderDetailDto with strict server-side redaction:
 * - `rate` & `amount` are stripped unless actor holds `orders:rate:read` (or `*`).
 * - `stageData` contains ONLY dynamic processes in this order's flow that the actor is authorized to read/update.
 */
export function mapOrderDocToDetailDto(
  order: OrderDoc,
  stage: Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'> | undefined,
  actorPermissions: ReadonlySet<string>,
  allStages: readonly StageDefinitionDoc[] = [],
): SalesOrderDetailDto {
  const stageLookup = allStages.length > 0 ? new Map(allStages.map((s) => [s.key, s])) : stage;
  const base = mapOrderDocToDto(order, stageLookup);
  const canViewRates = hasPermission(actorPermissions, PERMISSIONS.ORDERS_RATE_READ);

  const processFlow = resolveOrderProcessFlow(order, allStages);
  const globalByKey = new Map(allStages.map((s) => [s.key, s]));

  const accessibleStageKeys: string[] = [];
  const editableStageKeys: string[] = [];
  const rawStageData = order.stageData ?? {};
  const filteredStageData: Record<string, Record<string, unknown>> = {};
  const rawStatuses = order.stageStatuses ?? {};
  const normalizedStatuses: Record<string, StageStatusValue> = {};

  const flowKeys = processFlow.map((s) => s.stageKey);
  const flowKeySet = new Set(flowKeys);
  const activeStepSet = new Set(processFlow.filter((s) => s.isActive).map((s) => s.stageKey));
  const activeOrderStageSet = new Set(base.activeStageKeys);

  // Include historical keys persisted in stageData (e.g., draft/completed before flow edit) without adding unrequested global steps.
  const orderedStageKeys = [...flowKeys];
  for (const key of Object.keys(rawStageData)) {
    if (!flowKeySet.has(key) && rawStageData[key] && Object.keys(rawStageData[key]).length > 0) {
      flowKeySet.add(key);
      orderedStageKeys.push(key);
    }
  }

  for (const key of orderedStageKeys) {
    const readPerm = getProcessReadPermission(key);
    const updatePerm = getProcessUpdatePermission(key);
    const canRead = hasPermission(actorPermissions, readPerm);
    const canUpdate = hasPermission(actorPermissions, updatePerm);
    const globalActive = globalByKey.has(key) ? Boolean(globalByKey.get(key)!.isActive) : true;
    if (canRead || canUpdate) {
      accessibleStageKeys.push(key);
      filteredStageData[key] =
        rawStageData[key] && typeof rawStageData[key] === 'object' ? rawStageData[key] : {};
    }
    if (canUpdate && activeStepSet.has(key) && globalActive) {
      editableStageKeys.push(key);
    }

    const val = rawStatuses[key];
    if (val === 'upcoming' || val === 'in_progress' || val === 'completed') {
      normalizedStatuses[key] = val;
    } else if (order.status === 'DISPATCHED') {
      normalizedStatuses[key] = 'completed';
    } else if (activeOrderStageSet.has(key) && order.status === 'ACTIVE') {
      normalizedStatuses[key] = 'in_progress';
    } else {
      normalizedStatuses[key] = 'upcoming';
    }
  }

  const history: OrderHistoryEntryDto[] = [...(order.history ?? [])]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .map((entry) => ({
      id: entry._id.toHexString(),
      action: entry.action,
      summary: entry.summary,
      actorName: entry.actorName,
      actorEmail: entry.actorEmail,
      stageKey: entry.stageKey ?? null,
      timestamp: new Date(entry.timestamp).toISOString(),
    }));

  const comments: OrderCommentDto[] = [...(order.comments ?? [])]
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .map((comment) => ({
      id: comment._id.toHexString(),
      body: comment.body,
      authorId: comment.authorId.toHexString(),
      authorName: comment.authorName,
      authorEmail: comment.authorEmail,
      createdAt: new Date(comment.createdAt).toISOString(),
    }));

  const createdIso = order.createdAt
    ? new Date(order.createdAt).toISOString()
    : order.orderDate.toISOString();
  const updatedIso = order.updatedAt ? new Date(order.updatedAt).toISOString() : createdIso;

  const sanitizedBrandSnapshot = order.brandSnapshot
    ? {
        ...order.brandSnapshot,
        packagingOptions: sanitizePackagingOptions(order.brandSnapshot.packagingOptions),
      }
    : null;

  return {
    ...base,
    productId: order.productId ? order.productId.toHexString() : null,
    brandSnapshot: sanitizedBrandSnapshot,
    printedFoilKg: order.printedFoilKg ?? null,
    baseFoilKg: order.baseFoilKg ?? null,
    shelfLifeMonths: order.shelfLifeMonths ?? order.brandSnapshot?.shelfLifeMonths ?? null,
    mfgCode: order.mfgCode ?? null,
    mrp: order.mrp ?? order.brandSnapshot?.mrp ?? null,
    rate: canViewRates ? (order.rate ?? null) : null,
    amount: canViewRates ? (order.amount ?? null) : null,
    remarks: order.remarks ?? null,
    cancelReason: order.cancelReason ?? null,
    version: order.version ?? 0,
    canViewRates,
    processFlow,
    accessibleStageKeys,
    editableStageKeys,
    stageStatuses: normalizedStatuses,
    stageData: filteredStageData,
    history,
    comments,
    createdAt: createdIso,
    updatedAt: updatedIso,
  };
}

export const orderRepository = {
  async aggregateDashboardSummary(
    baseMatch: FilterQuery<OrderDoc>,
    recentMatch: FilterQuery<OrderDoc>,
    recentLimit = 25,
  ): Promise<DashboardFacetResult> {
    const [result] = await OrderModel.aggregate<DashboardFacetResult>([
      { $match: baseMatch },
      {
        $facet: {
          kpis: [
            {
              $group: {
                _id: null,
                total: { $sum: 1 },
                active: { $sum: { $cond: [{ $eq: ['$status', 'ACTIVE'] }, 1, 0] } },
                dispatched: { $sum: { $cond: [{ $eq: ['$status', 'DISPATCHED'] }, 1, 0] } },
                cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },
              },
            },
          ],
          stageCounts: [
            { $match: { status: { $ne: 'CANCELLED' } } },
            {
              $project: {
                keys: {
                  $cond: [
                    {
                      $and: [
                        { $eq: ['$status', 'ACTIVE'] },
                        { $gt: [{ $size: { $ifNull: ['$activeStageKeys', []] } }, 0] },
                      ],
                    },
                    '$activeStageKeys',
                    ['$stageKey'],
                  ],
                },
              },
            },
            { $unwind: '$keys' },
            { $group: { _id: '$keys', count: { $sum: 1 } } },
          ],
          activeSlaRows: [
            { $match: { status: 'ACTIVE' } },
            {
              $project: {
                stageKey: 1,
                activeStageKeys: 1,
                stageStartedAt: 1,
                stageCompletionDays: 1,
                processFlow: 1,
              },
            },
          ],
          recentOrders: [
            { $match: recentMatch },
            { $sort: { orderDate: -1 } },
            { $limit: recentLimit },
          ],
        },
      },
    ]);
    return result ?? { kpis: [], stageCounts: [], activeSlaRows: [], recentOrders: [] };
  },

  async findByFilter(filter: FilterQuery<OrderDoc>) {
    return OrderModel.find(filter).sort({ orderDate: -1, createdAt: -1 }).lean<OrderDoc[]>();
  },

  async findById(id: string, session?: mongoose.ClientSession) {
    return OrderModel.findById(id, null, { session }).lean<OrderDoc | null>();
  },

  async countReferencingStage(stageKey: string, session?: mongoose.ClientSession): Promise<number> {
    const key = stageKey.trim().toLowerCase();
    return OrderModel.countDocuments(
      {
        $or: [
          { stageKey: key },
          { activeStageKeys: key },
          { 'processFlow.stageKey': key },
          { [`stageStatuses.${key}`]: { $in: ['in_progress', 'completed'] } },
          { [`stageData.${key}`]: { $exists: true, $ne: {} } },
        ],
      },
      { session },
    );
  },

  async countByStageReferences(stageKeys: readonly string[]): Promise<Map<string, number>> {
    const entries = await Promise.all(
      stageKeys.map(async (key) => [key, await this.countReferencingStage(key)] as const),
    );
    return new Map(entries);
  },

  async findMaxOrderSequenceForPrefix(
    prefix: string,
    session?: mongoose.ClientSession,
  ): Promise<number> {
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const docs = await OrderModel.find(
      { orderNo: new RegExp(`^${escaped}\\d+$`) },
      { orderNo: 1 },
      { session },
    ).lean<Array<{ orderNo: string }>>();
    let maxSeq = 0;
    for (const doc of docs) {
      const tail = doc.orderNo.slice(prefix.length);
      const parsed = Number.parseInt(tail, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
    return maxSeq;
  },

  async create(
    data: Omit<OrderDoc, '_id' | 'createdAt' | 'updatedAt'>,
    session: mongoose.ClientSession,
  ) {
    const [created] = await OrderModel.create([data], { session });
    return created!.toObject<OrderDoc>();
  },

  async updateWithVersion(
    id: string,
    expectedVersion: number,
    setFields: Record<string, unknown>,
    pushHistory: Omit<OrderHistoryDoc, '_id'>,
    session: mongoose.ClientSession,
  ) {
    const versionClause =
      expectedVersion === 0
        ? { $or: [{ version: 0 }, { version: { $exists: false } }] }
        : { version: expectedVersion };
    return OrderModel.findOneAndUpdate(
      { _id: id, ...versionClause },
      {
        $set: setFields,
        $inc: { version: 1 },
        $push: { history: { _id: new mongoose.Types.ObjectId(), ...pushHistory } },
      },
      { new: true, session },
    ).lean<OrderDoc | null>();
  },

  async updateStageState(
    id: string,
    setFields: Record<string, unknown>,
    pushHistory: Omit<OrderHistoryDoc, '_id'>,
    session: mongoose.ClientSession,
  ) {
    return OrderModel.findByIdAndUpdate(
      id,
      {
        $set: setFields,
        $inc: { version: 1 },
        $push: { history: { _id: new mongoose.Types.ObjectId(), ...pushHistory } },
      },
      { new: true, session },
    ).lean<OrderDoc | null>();
  },

  async appendComment(
    id: string,
    comment: Omit<OrderCommentDoc, '_id'>,
    historyEntry: Omit<OrderHistoryDoc, '_id'>,
    session: mongoose.ClientSession,
  ) {
    return OrderModel.findByIdAndUpdate(
      id,
      {
        $inc: { version: 1 },
        $push: {
          comments: { _id: new mongoose.Types.ObjectId(), ...comment },
          history: { _id: new mongoose.Types.ObjectId(), ...historyEntry },
        },
      },
      { new: true, session },
    ).lean<OrderDoc | null>();
  },

  async updateStageSla(
    id: string,
    params: {
      stageCompletionDays: number;
      stageStartedAt?: Date;
      processFlow?: OrderProcessStepDoc[];
      historyEntry?: Omit<OrderHistoryDoc, '_id'>;
    },
    session: mongoose.ClientSession,
  ) {
    const setFields: {
      stageCompletionDays: number;
      stageStartedAt?: Date;
      processFlow?: OrderProcessStepDoc[];
    } = {
      stageCompletionDays: params.stageCompletionDays,
    };
    if (params.stageStartedAt) {
      setFields.stageStartedAt = params.stageStartedAt;
    }
    if (params.processFlow) {
      setFields.processFlow = params.processFlow;
    }
    const update: Record<string, unknown> = { $set: setFields };
    if (params.historyEntry) {
      update.$push = {
        history: { _id: new mongoose.Types.ObjectId(), ...params.historyEntry },
      };
    }
    return OrderModel.findByIdAndUpdate(id, update, { new: true, session }).lean<OrderDoc | null>();
  },
};
