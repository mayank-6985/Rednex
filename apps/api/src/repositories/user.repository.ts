import mongoose, { type FilterQuery, type Model, Schema, type Types } from 'mongoose';
import { type PlantScope, type UserDto, type UserStatus } from '@sanolet/contracts';
import { type RoleDoc } from './role.repository';

export interface UserDoc {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  roleId: Types.ObjectId;
  plantScope: PlantScope;
  status: UserStatus;
  mustChangePassword: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  __v: number;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    roleId: { type: Schema.Types.ObjectId, ref: 'Role', required: true },
    plantScope: { type: String, enum: ['All', 'Beta', 'General'], default: 'All' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    mustChangePassword: { type: Boolean, default: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  {
    collection: 'users',
    timestamps: true,
    optimisticConcurrency: true,
    versionKey: '__v',
  },
);

export const UserModel: Model<UserDoc> =
  (mongoose.models.User as Model<UserDoc> | undefined) ??
  mongoose.model<UserDoc>('User', UserSchema);

export function toUserDto(user: UserDoc, role: RoleDoc | null | undefined): UserDto {
  return {
    id: user._id.toHexString(),
    name: user.name,
    email: user.email,
    roleId: user.roleId.toHexString(),
    roleKey: role?.key ?? 'unknown',
    roleName: role?.name ?? 'Unknown Role',
    plantScope: user.plantScope,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    version: user.__v,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export const userRepository = {
  async findByEmail(email: string, session?: mongoose.ClientSession) {
    return UserModel.findOne({ email: email.trim().toLowerCase() }, null, {
      session,
    }).lean<UserDoc | null>();
  },
  async findById(id: string | Types.ObjectId, session?: mongoose.ClientSession) {
    return UserModel.findById(id, null, { session }).lean<UserDoc | null>();
  },
  async findByIdDocument(id: string, session?: mongoose.ClientSession) {
    return UserModel.findById(id, null, { session });
  },
  async list(params: {
    filter: FilterQuery<UserDoc>;
    sort: Record<string, 1 | -1>;
    skip: number;
    limit: number;
  }) {
    const [items, total] = await Promise.all([
      UserModel.find(params.filter)
        .sort(params.sort)
        .skip(params.skip)
        .limit(params.limit)
        .lean<UserDoc[]>(),
      UserModel.countDocuments(params.filter),
    ]);
    return { items, total };
  },
  async countActiveByRole(
    roleId: Types.ObjectId,
    excludeUserId?: string,
    session?: mongoose.ClientSession,
  ) {
    const filter: FilterQuery<UserDoc> = { roleId, status: 'active' };
    if (excludeUserId) {
      filter._id = { $ne: new mongoose.Types.ObjectId(excludeUserId) };
    }
    return UserModel.countDocuments(filter, { session });
  },
  async countByRoleGroups() {
    return UserModel.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $group: { _id: '$roleId', count: { $sum: 1 } } },
    ]);
  },
  async create(
    data: Pick<
      UserDoc,
      'name' | 'email' | 'passwordHash' | 'roleId' | 'plantScope' | 'status' | 'mustChangePassword'
    >,
    session?: mongoose.ClientSession,
  ) {
    const [created] = await UserModel.create([data], { session });
    return created!.toObject<UserDoc>();
  },
  async updateLoginFailure(
    userId: Types.ObjectId,
    failedLoginAttempts: number,
    lockedUntil: Date | null,
  ) {
    await UserModel.updateOne({ _id: userId }, { $set: { failedLoginAttempts, lockedUntil } });
  },
  async clearLoginFailures(userId: Types.ObjectId, session?: mongoose.ClientSession) {
    await UserModel.updateOne(
      { _id: userId },
      { $set: { failedLoginAttempts: 0, lockedUntil: null } },
      { session },
    );
  },
  async updatePassword(
    userId: Types.ObjectId,
    passwordHash: string,
    mustChangePassword: boolean,
    session?: mongoose.ClientSession,
  ) {
    return UserModel.findByIdAndUpdate(
      userId,
      {
        $set: {
          passwordHash,
          mustChangePassword,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
        $inc: { __v: 1 },
      },
      { new: true, session },
    ).lean<UserDoc | null>();
  },
  async updateStatus(userId: Types.ObjectId, status: UserStatus, session?: mongoose.ClientSession) {
    return UserModel.findByIdAndUpdate(
      userId,
      { $set: { status }, $inc: { __v: 1 } },
      { new: true, session },
    ).lean<UserDoc | null>();
  },
};
