import {
  type OrderBadgeDto,
  type OrderBrandSnapshot,
  type OrderCommentDto,
  type OrderHistoryAction,
  type OrderHistoryEntryDto,
  type OrderStatus,
  type Plant,
  type ProductType,
  type QaStatus,
  type RecentOrderDto,
  type SalesOrderDetailDto,
  type ShelfLifeMonths,
  type StageStatusValue,
  computeStageSlaStatus,
  formatOrderQtyDisplay,
  getProcessReadPermission,
  getProcessUpdatePermission,
  hasPermission,
  PERMISSIONS,
} from '@sanolet/contracts';
import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { type StageDefinitionDoc } from './stage.repository';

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
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
  stageStatuses?: Record<string, StageStatusValue>;
  stageData?: Record<string, Record<string, unknown>>;
  history?: OrderHistoryDoc[];
  comments?: OrderCommentDoc[];
  version?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

const OrderHistorySubSchema = new Schema<OrderHistoryDoc>(
  {
    action: {
      type: String,
      enum: [
        'order_created',
        'order_updated',
        'order_cancelled',
        'order_sla_updated',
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
    status: { type: String, enum: ['ACTIVE', 'DISPATCHED', 'CANCELLED'], required: true },
    qaStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'NOT_APPLICABLE'],
      default: 'NOT_APPLICABLE',
    },
    orderDate: { type: Date, required: true },
    stageStartedAt: { type: Date, required: true, default: () => new Date() },
    stageCompletionDays: { type: Number, default: null },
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
    stageStartedAt?: Date;
    stageCompletionDays?: number | null;
  }>;
  recentOrders: OrderDoc[];
}

export function mapOrderDocToDto(
  order: OrderDoc,
  stage?: Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'>,
): RecentOrderDto {
  const badges: OrderBadgeDto[] = [];
  if (order.status === 'CANCELLED') {
    badges.push({ label: 'Cancelled', tone: 'danger' });
  } else if (order.status === 'DISPATCHED') {
    badges.push({ label: stage?.label ?? 'Dispatched', tone: 'success' });
  } else if (order.stageKey === 'unassigned') {
    badges.push({ label: 'No Process Assigned', tone: 'neutral' });
  } else {
    badges.push({ label: stage?.label ?? order.stageKey, tone: 'primary' });
  }
  if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
    badges.push({ label: 'QA Pending', tone: 'warning' });
  }

  const startedAt = order.stageStartedAt ?? order.orderDate;
  const effectiveDays = order.stageCompletionDays ?? stage?.targetDays ?? null;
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
          : (stage?.label ?? order.stageKey),
    stageColorToken: stage?.colorToken ?? 'slate',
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
 * - `stageData` contains ONLY dynamic processes the actor is authorized to read/update.
 */
export function mapOrderDocToDetailDto(
  order: OrderDoc,
  stage: Pick<StageDefinitionDoc, 'key' | 'label' | 'colorToken' | 'targetDays'> | undefined,
  actorPermissions: ReadonlySet<string>,
  allStages: readonly Pick<StageDefinitionDoc, 'key' | 'isActive' | 'displayOrder'>[] = [],
): SalesOrderDetailDto {
  const base = mapOrderDocToDto(order, stage);
  const canViewRates = hasPermission(actorPermissions, PERMISSIONS.ORDERS_RATE_READ);

  const accessibleStageKeys: string[] = [];
  const editableStageKeys: string[] = [];
  const rawStageData = order.stageData ?? {};
  const filteredStageData: Record<string, Record<string, unknown>> = {};
  const rawStatuses = order.stageStatuses ?? {};
  const normalizedStatuses: Record<string, StageStatusValue> = {};

  const orderedStageKeys = [...allStages]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((s) => s.key);
  const stageKeySet = new Set(orderedStageKeys);
  const activeStageKeySet = new Set(allStages.filter((s) => s.isActive).map((s) => s.key));

  // Include historical keys persisted on the order even if a process was archived later.
  for (const key of Object.keys(rawStageData)) {
    if (!stageKeySet.has(key)) {
      stageKeySet.add(key);
      orderedStageKeys.push(key);
    }
  }
  for (const key of Object.keys(rawStatuses)) {
    if (!stageKeySet.has(key)) {
      stageKeySet.add(key);
      orderedStageKeys.push(key);
    }
  }

  for (const key of orderedStageKeys) {
    const readPerm = getProcessReadPermission(key);
    const updatePerm = getProcessUpdatePermission(key);
    const canRead = hasPermission(actorPermissions, readPerm);
    const canUpdate = hasPermission(actorPermissions, updatePerm);
    if (canRead || canUpdate) {
      accessibleStageKeys.push(key);
      filteredStageData[key] =
        rawStageData[key] && typeof rawStageData[key] === 'object' ? rawStageData[key] : {};
    }
    if (canUpdate && activeStageKeySet.has(key)) {
      editableStageKeys.push(key);
    }

    const val = rawStatuses[key];
    if (val === 'upcoming' || val === 'in_progress' || val === 'completed') {
      normalizedStatuses[key] = val;
    } else if (order.status === 'DISPATCHED') {
      normalizedStatuses[key] = 'completed';
    } else if (order.stageKey === key && order.status === 'ACTIVE') {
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

  return {
    ...base,
    productId: order.productId ? order.productId.toHexString() : null,
    brandSnapshot: order.brandSnapshot ?? null,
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
            { $group: { _id: '$stageKey', count: { $sum: 1 } } },
          ],
          activeSlaRows: [
            { $match: { status: 'ACTIVE' } },
            { $project: { stageKey: 1, stageStartedAt: 1, stageCompletionDays: 1 } },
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
      historyEntry?: Omit<OrderHistoryDoc, '_id'>;
    },
    session: mongoose.ClientSession,
  ) {
    const setFields: { stageCompletionDays: number; stageStartedAt?: Date } = {
      stageCompletionDays: params.stageCompletionDays,
    };
    if (params.stageStartedAt) {
      setFields.stageStartedAt = params.stageStartedAt;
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
