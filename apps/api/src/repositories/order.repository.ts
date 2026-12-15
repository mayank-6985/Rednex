import {
  type OrderBadgeDto,
  type OrderStatus,
  type Plant,
  type QaStatus,
  type RecentOrderDto,
  computeStageSlaStatus,
} from '@rednex/contracts';
import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { type StageDefinitionDoc } from './stage.repository';

export interface OrderDoc {
  _id: Types.ObjectId;
  orderNo: string;
  party: string;
  brand: string;
  plant: Plant;
  stageKey: string;
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
}

const OrderSchema = new Schema<OrderDoc>(
  {
    orderNo: { type: String, required: true, trim: true },
    party: { type: String, required: true, trim: true },
    brand: { type: String, required: true, trim: true },
    plant: { type: String, enum: ['Beta', 'General'], required: true },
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
  },
  { collection: 'orders', versionKey: false },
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
    badges.push({ label: 'Dispatched', tone: 'success' });
  } else {
    badges.push({ label: stage?.label ?? order.stageKey, tone: 'primary' });
  }
  if (order.qaStatus === 'PENDING' && order.status !== 'CANCELLED') {
    badges.push({ label: 'QA Pending', tone: 'warning' });
  }

  const startedAt = order.stageStartedAt ?? order.orderDate;
  const effectiveDays = order.stageCompletionDays ?? stage?.targetDays ?? null;
  const sla = computeStageSlaStatus(startedAt, effectiveDays, order.status);

  return {
    id: order._id.toHexString(),
    orderNo: order.orderNo,
    party: order.party,
    brand: order.brand,
    plant: order.plant,
    stageKey: order.stageKey,
    stageLabel: order.status === 'CANCELLED' ? 'Cancelled' : (stage?.label ?? order.stageKey),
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
    return OrderModel.find(filter).sort({ orderDate: -1 }).lean<OrderDoc[]>();
  },

  async findById(id: string, session?: mongoose.ClientSession) {
    return OrderModel.findById(id, null, { session }).lean<OrderDoc | null>();
  },

  async updateStageSla(
    id: string,
    params: { stageCompletionDays: number; stageStartedAt?: Date },
    session: mongoose.ClientSession,
  ) {
    const setFields: { stageCompletionDays: number; stageStartedAt?: Date } = {
      stageCompletionDays: params.stageCompletionDays,
    };
    if (params.stageStartedAt) {
      setFields.stageStartedAt = params.stageStartedAt;
    }
    return OrderModel.findByIdAndUpdate(
      id,
      { $set: setFields },
      { new: true, session },
    ).lean<OrderDoc | null>();
  },
};
