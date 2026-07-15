import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IReport extends Document {
  userId: Types.ObjectId;
  scanId: Types.ObjectId;
  projectName: string;
  reportData: Record<string, unknown>;
  generatedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReportSchema = new Schema<IReport>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scanId: {
      type: Schema.Types.ObjectId,
      ref: 'ScanResult',
      required: true,
      index: true,
    },
    projectName: {
      type: String,
      required: true,
      trim: true,
    },
    reportData: {
      type: Schema.Types.Mixed,
      required: true,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

ReportSchema.index({ userId: 1, createdAt: -1 });
ReportSchema.index({ userId: 1, scanId: 1 });

export const Report = mongoose.model<IReport>('Report', ReportSchema);
