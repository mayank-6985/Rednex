import mongoose, { type Model, Schema, type Types } from 'mongoose';
import { type StageColorToken, type StageDefinitionDto } from '@rednex/contracts';

export interface StageDefinitionDoc {
  _id: Types.ObjectId;
  key: string;
  label: string;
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
  __v: number;
}

const StageDefinitionSchema = new Schema<StageDefinitionDoc>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    sequence: { type: Number, required: true },
    displayOrder: { type: Number, required: true },
    isParallel: { type: Boolean, default: false },
    parallelGroupId: { type: String, default: null },
    isSequenceLocked: { type: Boolean, default: false },
    isSystem: { type: Boolean, default: true },
    isTerminal: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    showInSidebar: { type: Boolean, default: true },
    sidebarPath: { type: String, required: true },
    requiredPermission: { type: String, required: true },
    colorToken: { type: String, required: true },
    targetDays: { type: Number, default: null },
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

export function toStageDto(doc: StageDefinitionDoc): StageDefinitionDto {
  return {
    id: doc._id.toHexString(),
    key: doc.key,
    label: doc.label,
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
