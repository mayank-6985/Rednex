import mongoose, { type Model, Schema, type Types } from 'mongoose';

export interface SessionDoc {
  _id: Types.ObjectId;
  tokenHash: string;
  csrfToken: string;
  userId: Types.ObjectId;
  expiresAt: Date;
  ip: string;
  userAgent: string;
  createdAt: Date;
}

const SessionSchema = new Schema<SessionDoc>(
  {
    tokenHash: { type: String, required: true },
    csrfToken: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    expiresAt: { type: Date, required: true },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { collection: 'sessions', timestamps: { createdAt: true, updatedAt: false } },
);

export const SessionModel: Model<SessionDoc> =
  (mongoose.models.Session as Model<SessionDoc> | undefined) ??
  mongoose.model<SessionDoc>('Session', SessionSchema);

export const sessionRepository = {
  async create(data: Omit<SessionDoc, '_id' | 'createdAt'>, session?: mongoose.ClientSession) {
    const [created] = await SessionModel.create([data], { session });
    return created!.toObject() as SessionDoc;
  },
  async findActiveByTokenHash(tokenHash: string) {
    return SessionModel.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
    }).lean<SessionDoc | null>();
  },
  async deleteByTokenHash(tokenHash: string) {
    await SessionModel.deleteOne({ tokenHash });
  },
  async deleteAllForUser(userId: Types.ObjectId | string, session?: mongoose.ClientSession) {
    await SessionModel.deleteMany({ userId }, { session });
  },
  async extendExpiry(id: Types.ObjectId, expiresAt: Date) {
    await SessionModel.updateOne({ _id: id }, { $set: { expiresAt } });
  },
};
