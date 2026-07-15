import mongoose, { Document, Schema, Types } from 'mongoose';

// ─── Sub-document interfaces ──────────────────────────────────────────────────

export interface IVulnerabilitySummary {
  id: string;
  aliases: string[];
  summary: string;
  severity: string | null;
  fixedVersions: string[];
  referenceUrl: string | null;
  published: string | null;
}

export interface IPackageScanResult {
  package: string;
  version: string;
  ecosystem: string;
  vulnerabilities: IVulnerabilitySummary[];
}

/** Slim shape for storing every parsed dependency (including safe ones) */
export interface IAllDependency {
  name: string;
  version: string;
  ecosystem: string;
}

// ─── Main document interface ──────────────────────────────────────────────────

export interface IScanResult extends Document {
  userId: Types.ObjectId;
  projectName: string;
  fileName: string;
  fileType: string;
  scanDate: Date;
  totalDependencies: number;
  vulnerablePackages: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  scanStatus: 'COMPLETED' | 'FAILED' | 'PARTIAL';
  riskScore: number;
  securityStatus: string;
  results: IPackageScanResult[];
  allDependencies: IAllDependency[];
  createdAt: Date;
}

// ─── Sub-document schemas ─────────────────────────────────────────────────────

const VulnerabilitySummarySchema = new Schema<IVulnerabilitySummary>(
  {
    id: { type: String, required: true },
    aliases: { type: [String], default: [] },
    summary: { type: String, default: 'No summary available.' },
    severity: { type: String, default: null },
    fixedVersions: { type: [String], default: [] },
    referenceUrl: { type: String, default: null },
    published: { type: String, default: null },
  },
  { _id: false } // no separate _id for embedded vulns
);

const PackageScanResultSchema = new Schema<IPackageScanResult>(
  {
    package: { type: String, required: true },
    version: { type: String, required: true },
    ecosystem: { type: String, required: true },
    vulnerabilities: { type: [VulnerabilitySummarySchema], default: [] },
  },
  { _id: false }
);

const AllDependencySchema = new Schema<IAllDependency>(
  {
    name:      { type: String, required: true },
    version:   { type: String, required: true },
    ecosystem: { type: String, required: true },
  },
  { _id: false }
);

// ─── Main schema ──────────────────────────────────────────────────────────────

const ScanResultSchema = new Schema<IScanResult>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileType: {
      type: String,
      required: true,
      enum: ['npm', 'PyPI', 'Maven'],
    },
    scanDate: {
      type: Date,
      default: Date.now,
    },
    totalDependencies: {
      type: Number,
      required: true,
      min: 0,
    },
    vulnerablePackages: {
      type: Number,
      required: true,
      min: 0,
    },
    criticalCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    highCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    mediumCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lowCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    scanStatus: {
      type: String,
      enum: ['COMPLETED', 'FAILED', 'PARTIAL'],
      default: 'COMPLETED',
    },
    riskScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    securityStatus: {
      type: String,
      enum: ['Excellent', 'Good', 'Moderate', 'High Risk', 'Critical Risk'],
      default: 'Excellent',
    },
    results: {
      type: [PackageScanResultSchema],
      default: [],
    },
    allDependencies: {
      type: [AllDependencySchema],
      default: [],
    },
  },
  {
    timestamps: true, // adds createdAt + updatedAt automatically
  }
);

// Compound index: fast lookup of all scans for a user, newest first
ScanResultSchema.index({ userId: 1, createdAt: -1 });

export const ScanResult = mongoose.model<IScanResult>('ScanResult', ScanResultSchema);
