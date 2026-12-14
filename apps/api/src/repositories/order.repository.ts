import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { type OrderStatus, type Plant, type QaStatus } from '@rednex/contracts';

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
  },
  { collection: 'orders', versionKey: false },
);

export const OrderModel: Model<OrderDoc> =
  (mongoose.models.Order as Model<OrderDoc> | undefined) ??
  mongoose.model<OrderDoc>('Order', OrderSchema);

export interface DashboardFacetResult {
  kpis: Array<{ _id: null; total: number; active: number; dispatched: number; cancelled: number }>;
  stageCounts: Array<{ _id: string; count: number }>;
  recentOrders: OrderDoc[];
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
          recentOrders: [
            { $match: recentMatch },
            { $sort: { orderDate: -1 } },
            { $limit: recentLimit },
          ],
        },
      },
    ]);
    return result ?? { kpis: [], stageCounts: [], recentOrders: [] };
  },
};
