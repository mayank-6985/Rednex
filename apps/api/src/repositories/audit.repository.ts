import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { type AuditAction, type AuditLogDto, type AuditTargetResource } from '@rednex/contracts';

export interface AuditLogDoc {
  _id: Types.ObjectId;
  actorId: Types.ObjectId;
  actorName: string;
  actorEmail: string;
  targetResource: AuditTargetResource;
  targetId: string;
  action: AuditAction;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  timestamp: Date;
}

const AuditLogSchema = new Schema<AuditLogDoc>(
  {
    actorId: { type: Schema.Types.ObjectId, required: true },
    actorName: { type: String, required: true },
    actorEmail: { type: String, required: true },
    targetResource: {
      type: String,
      enum: ['user', 'role', 'stage', 'order', 'product'],
      required: true,
    },
    targetId: { type: String, required: true },
    action: {
      type: String,
      enum: [
        'create',
        'update',
        'status_change',
        'password_reset',
        'role_update',
        'stage_reorder',
        'stage_parallel_toggle',
        'stage_target_days_update',
        'order_sla_update',
        'order_create',
        'order_update',
        'order_cancel',
        'order_stage_update',
        'order_comment',
      ],
      required: true,
    },
    summary: { type: String, required: true },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    timestamp: { type: Date, default: () => new Date() },
  },
  { collection: 'audit_logs', versionKey: false },
);

export const AuditLogModel: Model<AuditLogDoc> =
  (mongoose.models.AuditLog as Model<AuditLogDoc> | undefined) ??
  mongoose.model<AuditLogDoc>('AuditLog', AuditLogSchema);

export function toAuditLogDto(doc: AuditLogDoc): AuditLogDto {
  return {
    id: doc._id.toHexString(),
    actorId: doc.actorId.toHexString(),
    actorName: doc.actorName,
    actorEmail: doc.actorEmail,
    targetResource: doc.targetResource,
    targetId: doc.targetId,
    action: doc.action,
    summary: doc.summary,
    before: doc.before ?? null,
    after: doc.after ?? null,
    timestamp: doc.timestamp.toISOString(),
  };
}

export const auditLogRepository = {
  async append(entry: Omit<AuditLogDoc, '_id' | 'timestamp'>, session?: mongoose.ClientSession) {
    const [created] = await AuditLogModel.create([{ ...entry, timestamp: new Date() }], {
      session,
    });
    return created!.toObject() as AuditLogDoc;
  },
  async list(params: { filter: FilterQuery<AuditLogDoc>; skip: number; limit: number }) {
    const [items, total] = await Promise.all([
      AuditLogModel.find(params.filter)
        .sort({ timestamp: -1 })
        .skip(params.skip)
        .limit(params.limit)
        .lean<AuditLogDoc[]>(),
      AuditLogModel.countDocuments(params.filter),
    ]);
    return { items, total };
  },
};
