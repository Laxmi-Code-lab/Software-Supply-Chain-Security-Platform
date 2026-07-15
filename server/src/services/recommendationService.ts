import { IPackageScanResult } from '../models/ScanResult';
import { classifySeverity } from './severityClassifier';
import {
  IRecommendation,
  Priority,
  RecommendationAction,
} from '../types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function severityToPriority(severity: string | null): Priority {
  const level = classifySeverity(severity);
  switch (level) {
    case 'CRITICAL': return 'Critical';
    case 'HIGH':     return 'High';
    case 'MEDIUM':   return 'Medium';
    default:         return 'Low';
  }
}

function priorityToAction(priority: Priority): RecommendationAction {
  switch (priority) {
    case 'Critical': return 'Upgrade immediately';
    case 'High':     return 'Upgrade soon';
    case 'Medium':   return 'Monitor';
    default:         return 'No action required';
  }
}

function riskReductionText(priority: Priority): string {
  switch (priority) {
    case 'Critical': return 'Eliminates critical attack surface. Upgrade immediately.';
    case 'High':     return 'Reduces high-severity exposure significantly.';
    case 'Medium':   return 'Lowers moderate risk when resources allow.';
    default:         return 'Minor security improvement.';
  }
}

/**
 * Picks the best recommended version from the union of all fixedVersions
 * across every vulnerability in this package. Returns the highest semver-like
 * string, or null if none is available.
 */
function pickBestFixedVersion(pkg: IPackageScanResult): string | null {
  const allFixed = pkg.vulnerabilities.flatMap((v) => v.fixedVersions ?? []);
  if (allFixed.length === 0) return null;

  // Sort descending by semver segments (best effort — avoids adding semver dep)
  const sorted = [...new Set(allFixed)].sort((a, b) => {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
      if (diff !== 0) return diff;
    }
    return 0;
  });

  return sorted[0];
}

/**
 * Determines the highest priority across all vulnerabilities in a package.
 */
function worstPriority(pkg: IPackageScanResult): Priority {
  const order: Priority[] = ['Critical', 'High', 'Medium', 'Low'];
  let worst: Priority = 'Low';

  for (const vuln of pkg.vulnerabilities) {
    const p = severityToPriority(vuln.severity);
    if (order.indexOf(p) < order.indexOf(worst)) worst = p;
  }

  return worst;
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Generates a list of remediation recommendations from scan results.
 * One recommendation is produced per vulnerable package.
 * Recommendations are sorted by priority (Critical first).
 */
export function generateRecommendations(
  results: IPackageScanResult[]
): IRecommendation[] {
  const priorityOrder: Priority[] = ['Critical', 'High', 'Medium', 'Low'];

  const recommendations: IRecommendation[] = results.map((pkg) => {
    const priority = worstPriority(pkg);
    const recommendedVersion = pickBestFixedVersion(pkg);
    // Representative severity: worst vuln's severity string
    const worstVuln = pkg.vulnerabilities.reduce<typeof pkg.vulnerabilities[0] | null>(
      (acc, v) => {
        if (!acc) return v;
        const ap = severityToPriority(acc.severity);
        const vp = severityToPriority(v.severity);
        return priorityOrder.indexOf(vp) < priorityOrder.indexOf(ap) ? v : acc;
      },
      null
    );

    return {
      package: pkg.package,
      currentVersion: pkg.version,
      recommendedVersion,
      ecosystem: pkg.ecosystem,
      severity: worstVuln?.severity ?? 'UNKNOWN',
      priority,
      recommendation: priorityToAction(priority),
      riskReduction: riskReductionText(priority),
      vulnerabilityIds: pkg.vulnerabilities.map((v) => v.id),
    };
  });

  return recommendations.sort(
    (a, b) => priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority)
  );
}
