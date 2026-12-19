import mongoose, { type Model, Schema, type Types } from 'mongoose';
import {
  type ProcessFieldDefinition,
  type StageColorToken,
  type StageDefinitionDto,
} from '@sanolet/contracts';

export interface StageDefinitionDoc {
  _id: Types.ObjectId;
  key: string;
  label: string;
  description: string;
  sequence: number;
  displayOrder: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  isSequenceLocked: boolean;
  isSystem: boolean;
  isTerminal: boolean;
  isActive: boolean;
  showInSidebar: boolean;
  sidebarPath: string;
  requiredPermission: string;
  colorToken: StageColorToken;
  targetDays: number | null;
  fields: ProcessFieldDefinition[];
  __v: number;
}

export const ProcessFieldSubSchema = new Schema<ProcessFieldDefinition>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['text', 'number', 'select', 'multi_select', 'date', 'boolean', 'textarea'],
      required: true,
    },
    required: { type: Boolean, default: false },
    placeholder: { type: String, required: false },
    helpText: { type: String, required: false },
    options: { type: [String], default: [] },
  },
  { _id: false },
);

const StageDefinitionSchema = new Schema<StageDefinitionDoc>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    sequence: { type: Number, required: true },
    displayOrder: { type: Number, required: true },
    isParallel: { type: Boolean, default: false },
    parallelGroupId: { type: String, default: null },
    isSequenceLocked: { type: Boolean, default: false },
    isSystem: { type: Boolean, default: false },
    isTerminal: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    showInSidebar: { type: Boolean, default: true },
    sidebarPath: { type: String, required: true },
    requiredPermission: { type: String, required: true },
    colorToken: { type: String, required: true },
    targetDays: { type: Number, default: null },
    fields: { type: [ProcessFieldSubSchema], default: [] },
  },
  {
    collection: 'stage_definitions',
    timestamps: true,
    optimisticConcurrency: true,
    versionKey: '__v',
  },
);

export const StageDefinitionModel: Model<StageDefinitionDoc> =
  (mongoose.models.StageDefinition as Model<StageDefinitionDoc> | undefined) ??
  mongoose.model<StageDefinitionDoc>('StageDefinition', StageDefinitionSchema);

export function toStageDto(doc: StageDefinitionDoc, orderCount?: number): StageDefinitionDto {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    label: doc.label,
    description: doc.description ?? '',
    sequence: doc.sequence,
    displayOrder: doc.displayOrder,
    isParallel: doc.isParallel,
    parallelGroupId: doc.parallelGroupId ?? null,
    isSequenceLocked: doc.isSequenceLocked,
    isSystem: doc.isSystem,
    isTerminal: doc.isTerminal,
    isActive: doc.isActive,
    showInSidebar: doc.showInSidebar,
    sidebarPath: doc.sidebarPath,
    requiredPermission: doc.requiredPermission,
    colorToken: doc.colorToken,
    targetDays: doc.targetDays ?? null,
    fields: (doc.fields ?? []).map((field) => ({
      key: field.key,
      label: field.label,
      type: field.type,
      required: Boolean(field.required),
      ...(field.placeholder ? { placeholder: field.placeholder } : {}),
      ...(field.helpText ? { helpText: field.helpText } : {}),
      options: [...(field.options ?? [])],
    })),
    ...(orderCount !== undefined ? { orderCount } : {}),
    version: doc.__v,
  };
}

export const stageRepository = {
  async findAll(session?: mongoose.ClientSession) {
    return StageDefinitionModel.find({}, null, { session })
      .sort({ displayOrder: 1 })
      .lean<StageDefinitionDoc[]>();
  },
  async findAllActive(session?: mongoose.ClientSession) {
    return StageDefinitionModel.find({ isActive: true }, null, { session })
      .sort({ displayOrder: 1 })
      .lean<StageDefinitionDoc[]>();
  },
  async findById(id: string, session?: mongoose.ClientSession) {
    return StageDefinitionModel.findById(id, null, { session }).lean<StageDefinitionDoc | null>();
  },
  async findByKey(key: string, session?: mongoose.ClientSession) {
    return StageDefinitionModel.findOne({ key: key.trim().toLowerCase() }, null, {
      session,
    }).lean<StageDefinitionDoc | null>();
  },
  async create(data: Omit<StageDefinitionDoc, '_id' | '__v'>, session: mongoose.ClientSession) {
    const [created] = await StageDefinitionModel.create([data], { session });
    return created!.toObject<StageDefinitionDoc>();
  },
  async updateWithVersion(
    id: string,
    expectedVersion: number,
    patch: Partial<
      Pick<
        StageDefinitionDoc,
        | 'label'
        | 'description'
        | 'colorToken'
        | 'targetDays'
        | 'isTerminal'
        | 'showInSidebar'
        | 'isActive'
        | 'isParallel'
        | 'parallelGroupId'
        | 'isSequenceLocked'
        | 'fields'
      >
    >,
    session: mongoose.ClientSession,
  ) {
    return StageDefinitionModel.findOneAndUpdate(
      { _id: id, __v: expectedVersion },
      { $set: patch, $inc: { __v: 1 } },
      { new: true, session },
    ).lean<StageDefinitionDoc | null>();
  },
  async deleteById(id: string, session: mongoose.ClientSession) {
    return StageDefinitionModel.findByIdAndDelete(id, {
      session,
    }).lean<StageDefinitionDoc | null>();
  },
  async updateTargetDays(id: string, targetDays: number, session: mongoose.ClientSession) {
    return StageDefinitionModel.findByIdAndUpdate(
      id,
      { $set: { targetDays }, $inc: { __v: 1 } },
      { new: true, session },
    ).lean<StageDefinitionDoc | null>();
  },
  /**
   * Uses a two-phase bulkWrite (negative temporary displayOrder, then final positive
   * order) so the unique index on `displayOrder` never trips during atomic swaps.
   */
  async persistSequenceBatch(
    nextStages: readonly StageDefinitionDto[],
    session: mongoose.ClientSession,
  ) {
    if (nextStages.length === 0) return;
    const tempOps = nextStages.map((stage, index) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(stage.id) },
        update: { $set: { displayOrder: -(index + 1) } },
      },
    }));
    await StageDefinitionModel.bulkWrite(tempOps, { session });

    const finalOps = nextStages.map((stage) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(stage.id) },
        update: {
          $set: {
            displayOrder: stage.displayOrder,
            sequence: stage.sequence,
            isParallel: stage.isParallel,
            parallelGroupId: stage.parallelGroupId,
            isSequenceLocked: stage.isSequenceLocked,
          },
          $inc: { __v: 1 },
        },
      },
    }));
    await StageDefinitionModel.bulkWrite(finalOps, { session });
  },
};
