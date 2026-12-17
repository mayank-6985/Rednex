import mongoose, { type Model, Schema, type Types } from 'mongoose';
import { type RoleDto } from '@sanolet/contracts';

export interface RoleDoc {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<RoleDoc>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    isSystem: { type: Boolean, default: false },
    permissions: { type: [String], default: [] },
  },
  { collection: 'roles', timestamps: true },
);

export const RoleModel: Model<RoleDoc> =
  (mongoose.models.Role as Model<RoleDoc> | undefined) ??
  mongoose.model<RoleDoc>('Role', RoleSchema);

export function toRoleDto(doc: RoleDoc, userCount?: number): RoleDto {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    name: doc.name,
    description: doc.description,
    isSystem: doc.isSystem,
    permissions: [...doc.permissions],
    ...(userCount !== undefined ? { userCount } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export const roleRepository = {
  async findAll(session?: mongoose.ClientSession) {
    return RoleModel.find({}, null, { session }).sort({ isSystem: -1, name: 1 }).lean<RoleDoc[]>();
  },
  async findById(id: string | Types.ObjectId, session?: mongoose.ClientSession) {
    return RoleModel.findById(id, null, { session }).lean<RoleDoc | null>();
  },
  async findByKey(key: string, session?: mongoose.ClientSession) {
    return RoleModel.findOne({ key }, null, { session }).lean<RoleDoc | null>();
  },
  async create(
    data: Pick<RoleDoc, 'key' | 'name' | 'description' | 'isSystem' | 'permissions'>,
    session?: mongoose.ClientSession,
  ) {
    const [created] = await RoleModel.create([data], { session });
    return created!.toObject() as RoleDoc;
  },
  async updateById(
    id: string,
    patch: Partial<Pick<RoleDoc, 'name' | 'description' | 'permissions'>>,
    session?: mongoose.ClientSession,
  ) {
    return RoleModel.findByIdAndUpdate(
      id,
      { $set: patch },
      { new: true, session },
    ).lean<RoleDoc | null>();
  },
  async removePermissions(permissions: readonly string[], session?: mongoose.ClientSession) {
    if (permissions.length === 0) return;
    await RoleModel.updateMany(
      {},
      { $pull: { permissions: { $in: [...permissions] } } },
      { session },
    );
  },
};
