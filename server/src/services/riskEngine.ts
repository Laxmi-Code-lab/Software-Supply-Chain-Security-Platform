import { PackageScanResult } from './osvService';
import { classifySeverity, SeverityLevel } from './severityClassifier';

// ─── Types ────────────────────────────────────────────────────────────────────

export type SecurityStatus =
  | 'Excellent'
  | 'Good'
  | 'Moderate'
  | 'High Risk'
  | 'Critical Risk';

export interface RiskReport {
  riskScore: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  unknownCount: number;
  totalVulnerabilities: number;
  securityStatus: SecurityStatus;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * Points deducted per vulnerability at each severity level.
 * Adjust these weights here without touching the algorithm.
 */
const SEVERITY_WEIGHTS: Record<SeverityLevel, number> = {
  CRITICAL: 10,
  HIGH:      7,
  MEDIUM:    4,
  LOW:       1,
  UNKNOWN:   2,
};

/**
 * Risk score thresholds → human-readable security status.
 * Evaluated top-to-bottom; first match wins.
 */
const STATUS_THRESHOLDS: Array<{ min: number; status: SecurityStatus }> = [
  { min: 90, status: 'Excellent' },
  { min: 75, status: 'Good' },
  { min: 50, status: 'Moderate' },
  { min: 25, status: 'High Risk' },
  { min:  0, status: 'Critical Risk' },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Maps a numeric risk score to a SecurityStatus label.
 */
function toSecurityStatus(score: number): SecurityStatus {
  for (const { min, status } of STATUS_THRESHOLDS) {
    if (score >= min) return status;
  }
  return 'Critical Risk';
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Calculates a risk score and security classification from OSV scan results.
 *
 * Algorithm:
 *   1. Start at 100.
 *   2. For every vulnerability, deduct the weight for its severity level.
 *   3. Clamp result to [0, 100].
 *   4. Map score to a SecurityStatus label.
 *
 * A scan with no vulnerabilities always returns score=100, status="Excellent".
 *
 * @param results - PackageScanResult[] from scanWithOSV()
 * @returns       RiskReport ready to persist and return to the client
 */
export function calculateRisk(results: PackageScanResult[]): RiskReport {
  const counts: Record<SeverityLevel, number> = {
    CRITICAL: 0,
    HIGH:     0,
    MEDIUM:   0,
    LOW:      0,
    UNKNOWN:  0,
  };

  // Tally every vulnerability by its severity level
  for (const pkg of results) {
    for (const vuln of pkg.vulnerabilities) {
      const level = classifySeverity(vuln.severity);
      counts[level]++;
    }
  }

  // Total deduction = sum(count × weight) for each severity level
  const deduction = (Object.keys(counts) as SeverityLevel[]).reduce(
    (total, level) => total + counts[level] * SEVERITY_WEIGHTS[level],
    0
  );

  const rawScore = 100 - deduction;
  const riskScore = Math.max(0, Math.min(100, rawScore));

  const totalVulnerabilities =
    counts.CRITICAL + counts.HIGH + counts.MEDIUM + counts.LOW + counts.UNKNOWN;

  return {
    riskScore,
    criticalCount: counts.CRITICAL,
    highCount:     counts.HIGH,
    mediumCount:   counts.MEDIUM,
    lowCount:      counts.LOW,
    unknownCount:  counts.UNKNOWN,
    totalVulnerabilities,
    securityStatus: toSecurityStatus(riskScore),
  };
}
