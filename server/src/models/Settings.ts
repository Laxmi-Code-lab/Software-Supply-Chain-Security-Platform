import mongoose, { Document, Schema, Types } from 'mongoose';

// ─── Interfaces ───────────────────────────────────────────────────────────────

export interface ICvssThresholds {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface ISettings extends Document {
  userId: Types.ObjectId;
  cvssThreshold: number;
  scanSchedule: 'daily' | 'weekly' | 'monthly' | 'manual';
  emailNotifications: boolean;
  browserNotifications: boolean;
  weeklyReports: boolean;
  criticalAlerts: boolean;
  autoDeleteUploads: boolean;
  cvssThresholds: ICvssThresholds;
  checklistItems: string[];  // labels of completed checklist actions
  createdAt: Date;
  updatedAt: Date;
}

// ─── Schema ───────────────────────────────────────────────────────────────────

const CvssThresholdsSchema = new Schema<ICvssThresholds>(
  {
    critical: { type: Number, default: 9.0, min: 0, max: 10 },
    high:     { type: Number, default: 7.0, min: 0, max: 10 },
    medium:   { type: Number, default: 4.0, min: 0, max: 10 },
    low:      { type: Number, default: 1.0, min: 0, max: 10 },
  },
  { _id: false }
);

const SettingsSchema = new Schema<ISettings>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,   // one document per user
      index: true,
    },
    cvssThreshold: {
      type: Number,
      default: 7.0,
      min: 0,
      max: 10,
    },
    scanSchedule: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'manual'],
      default: 'weekly',
    },
    emailNotifications: {
      type: Boolean,
      default: true,
    },
    browserNotifications: {
      type: Boolean,
      default: false,
    },
    weeklyReports: {
      type: Boolean,
      default: true,
    },
    criticalAlerts: {
      type: Boolean,
      default: true,
    },
    autoDeleteUploads: {
      type: Boolean,
      default: false,
    },
    cvssThresholds: {
      type: CvssThresholdsSchema,
      default: () => ({ critical: 9.0, high: 7.0, medium: 4.0, low: 1.0 }),
    },
    checklistItems: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

export const Settings = mongoose.model<ISettings>('Settings', SettingsSchema);
