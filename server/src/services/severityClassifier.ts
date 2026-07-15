import { PackageScanResult } from './osvService';

export type SeverityLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';

/**
 * Classifies a raw CVSS score string into a severity level.
 *
 * Accepts two formats:
 *   - Numeric string:  "9.8"
 *   - CVSS vector:     "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
 *     (base score is extracted from the vector via a lookup of the last
 *      severity word if present, or defaults to UNKNOWN)
 *
 * CVSS v3 thresholds (NIST NVD):
 *   CRITICAL  9.0 – 10.0
 *   HIGH      7.0 – 8.9
 *   MEDIUM    4.0 – 6.9
 *   LOW       0.1 – 3.9
 */
export function classifySeverity(raw: string | null): SeverityLevel {
  if (!raw) return 'UNKNOWN';

  // Try parsing a plain numeric score first (e.g. "9.8")
  const numeric = parseFloat(raw);
  if (!isNaN(numeric)) {
    if (numeric >= 9.0) return 'CRITICAL';
    if (numeric >= 7.0) return 'HIGH';
    if (numeric >= 4.0) return 'MEDIUM';
    if (numeric > 0) return 'LOW';
    return 'UNKNOWN';
  }

  // Plain severity words returned by database_specific (e.g. "HIGH", "CRITICAL")
  // or CVSS vector strings — check for keyword match
  const upper = raw.toUpperCase().trim();
  if (upper === 'CRITICAL'  || upper.includes('CRITICAL')) return 'CRITICAL';
  if (upper === 'HIGH'      || upper.includes('HIGH'))     return 'HIGH';
  if (upper === 'MODERATE'  || upper === 'MEDIUM' || upper.includes('MEDIUM')) return 'MEDIUM';
  if (upper === 'LOW'       || upper.includes('LOW'))      return 'LOW';

  return 'UNKNOWN';
}

export interface SeverityCounts {
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
}

/**
 * Counts vulnerabilities by severity across all scanned packages.
 */
export function countBySeverity(results: PackageScanResult[]): SeverityCounts {
  const counts: SeverityCounts = {
    criticalCount: 0,
    highCount: 0,
    mediumCount: 0,
    lowCount: 0,
  };

  for (const pkg of results) {
    for (const vuln of pkg.vulnerabilities) {
      const level = classifySeverity(vuln.severity);
      switch (level) {
        case 'CRITICAL': counts.criticalCount++; break;
        case 'HIGH':     counts.highCount++;     break;
        case 'MEDIUM':   counts.mediumCount++;   break;
        case 'LOW':      counts.lowCount++;      break;
        // UNKNOWN intentionally not counted
      }
    }
  }

  return counts;
}

/**
 * Derives ecosystem-to-fileType mapping used in ScanResult.fileType.
 */
export function ecosystemToFileType(
  ecosystem: string
): 'npm' | 'PyPI' | 'Maven' {
  switch (ecosystem) {
    case 'npm':   return 'npm';
    case 'PyPI':  return 'PyPI';
    case 'Maven': return 'Maven';
    default:      return 'npm';
  }
}
