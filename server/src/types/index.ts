import { Types } from 'mongoose';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export interface AuthRequest {
  user: { _id: Types.ObjectId; name: string; email: string };
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginationQuery {
  page?: string;
  limit?: string;
  sort?: string;
  order?: 'asc' | 'desc';
  search?: string;
  from?: string;
  to?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// ─── Recommendation ───────────────────────────────────────────────────────────

export type Priority = 'Critical' | 'High' | 'Medium' | 'Low';
export type RecommendationAction =
  | 'Upgrade immediately'
  | 'Upgrade soon'
  | 'Monitor'
  | 'No action required';

export interface IRecommendation {
  package: string;
  currentVersion: string;
  recommendedVersion: string | null;
  ecosystem: string;
  severity: string;
  priority: Priority;
  recommendation: RecommendationAction;
  riskReduction: string;
  vulnerabilityIds: string[];
}

// ─── Graph ────────────────────────────────────────────────────────────────────

export type NodeRiskLevel = 'safe' | 'medium' | 'high' | 'critical';

export interface GraphNode {
  id: string;
  type: 'project' | 'dependency' | 'vulnerable';
  data: {
    label: string;
    version: string;
    severity: string;
    riskLevel: NodeRiskLevel;
    vulnerabilityCount: number;
    color: string;
  };
  position: { x: number; y: number };
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: 'smoothstep';
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ─── Report ───────────────────────────────────────────────────────────────────

export interface ReportSection {
  title: string;
  content: Record<string, unknown>;
}

export interface IReportData {
  executiveSummary: Record<string, unknown>;
  scanMetadata: Record<string, unknown>;
  dependencyOverview: Record<string, unknown>;
  vulnerabilitySummary: Record<string, unknown>;
  cveAnalysis: unknown[];
  riskAssessment: Record<string, unknown>;
  recommendations: IRecommendation[];
  securityConclusion: Record<string, unknown>;
}
