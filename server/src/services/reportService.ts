import { IScanResult } from '../models/ScanResult';
import { generateRecommendations } from './recommendationService';
import { classifySeverity } from './severityClassifier';
import { IReportData } from '../types';

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Builds a complete structured security report from a stored scan document.
 * Pure function — no DB access, no side effects.
 */
export function buildReport(scan: IScanResult): IReportData {
  const recommendations = generateRecommendations(scan.results);

  // ── Section 1: Executive Summary ──────────────────────────────────────────
  const executiveSummary = {
    projectName: scan.projectName,
    scanDate: scan.scanDate,
    riskScore: scan.riskScore,
    securityStatus: scan.securityStatus,
    overallVerdict: verdictText(scan.riskScore),
    keyFindings: [
      `${scan.criticalCount} critical vulnerabilities require immediate attention.`,
      `${scan.highCount} high-severity issues should be addressed soon.`,
      `${scan.totalDependencies} total dependencies scanned.`,
      `${scan.vulnerablePackages} packages contain known vulnerabilities.`,
    ].filter((f) => !f.startsWith('0 ')),
  };

  // ── Section 2: Scan Metadata ───────────────────────────────────────────────
  const scanMetadata = {
    scanId: scan._id,
    fileName: scan.fileName,
    fileType: scan.fileType,
    scanDate: scan.scanDate,
    scanStatus: scan.scanStatus,
    ecosystem: scan.fileType,
  };

  // ── Section 3: Dependency Overview ────────────────────────────────────────
  const dependencyOverview = {
    totalDependencies: scan.totalDependencies,
    vulnerablePackages: scan.vulnerablePackages,
    safePackages: scan.totalDependencies - scan.vulnerablePackages,
    vulnerabilityRate:
      scan.totalDependencies > 0
        ? `${((scan.vulnerablePackages / scan.totalDependencies) * 100).toFixed(1)}%`
        : '0%',
  };

  // ── Section 4: Vulnerability Summary ──────────────────────────────────────
  const totalVulns =
    scan.criticalCount + scan.highCount + scan.mediumCount + scan.lowCount;

  const vulnerabilitySummary = {
    total: totalVulns,
    bySeverity: {
      critical: scan.criticalCount,
      high: scan.highCount,
      medium: scan.mediumCount,
      low: scan.lowCount,
    },
    mostSeverePackage: scan.results.length > 0 ? scan.results[0].package : null,
  };

  // ── Section 5: CVE Analysis ────────────────────────────────────────────────
  const cveAnalysis = scan.results.flatMap((pkg) =>
    pkg.vulnerabilities.map((vuln) => ({
      cveId: vuln.aliases.find((a) => a.startsWith('CVE-')) ?? vuln.id,
      osvId: vuln.id,
      package: pkg.package,
      version: pkg.version,
      summary: vuln.summary,
      severity: classifySeverity(vuln.severity),
      cvssScore: vuln.severity,
      fixedVersions: vuln.fixedVersions,
      referenceUrl: vuln.referenceUrl,
      published: vuln.published,
    }))
  );

  // ── Section 6: Risk Assessment ─────────────────────────────────────────────
  const riskAssessment = {
    riskScore: scan.riskScore,
    securityStatus: scan.securityStatus,
    scoreBreakdown: {
      base: 100,
      deductions: 100 - scan.riskScore,
      criticalDeduction: scan.criticalCount * 10,
      highDeduction: scan.highCount * 7,
      mediumDeduction: scan.mediumCount * 4,
      lowDeduction: scan.lowCount * 1,
    },
    interpretation: riskInterpretation(scan.riskScore),
  };

  // ── Section 7: Recommendations ────────────────────────────────────────────
  // (already generated above)

  // ── Section 8: Security Conclusion ────────────────────────────────────────
  const securityConclusion = {
    summary: conclusionText(scan.securityStatus),
    immediateActions: recommendations
      .filter((r) => r.recommendation === 'Upgrade immediately')
      .map((r) => `Upgrade ${r.package} from ${r.currentVersion} to ${r.recommendedVersion ?? 'latest'}`),
    nextSteps: [
      'Re-scan after applying recommended upgrades.',
      'Enable automated dependency monitoring.',
      'Review and update dependency policy.',
    ],
  };

  return {
    executiveSummary,
    scanMetadata,
    dependencyOverview,
    vulnerabilitySummary,
    cveAnalysis,
    riskAssessment,
    recommendations,
    securityConclusion,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function verdictText(score: number): string {
  if (score >= 90) return 'This project has excellent security posture.';
  if (score >= 75) return 'This project has a good security posture with minor issues.';
  if (score >= 50) return 'This project has moderate security concerns that should be addressed.';
  if (score >= 25) return 'This project is at high risk. Immediate action is recommended.';
  return 'This project is at critical risk. Urgent remediation is required.';
}

function riskInterpretation(score: number): string {
  if (score >= 90) return 'Minimal vulnerability exposure. Continue regular monitoring.';
  if (score >= 75) return 'Low vulnerability exposure. Address remaining issues promptly.';
  if (score >= 50) return 'Moderate vulnerability exposure. Prioritize high-severity fixes.';
  if (score >= 25) return 'High vulnerability exposure. Immediate remediation needed.';
  return 'Critical vulnerability exposure. Emergency response required.';
}

function conclusionText(status: string): string {
  switch (status) {
    case 'Excellent':     return 'Project dependencies are in excellent security health.';
    case 'Good':          return 'Project has a good security standing with minor improvements needed.';
    case 'Moderate':      return 'Project requires attention to address moderate security risks.';
    case 'High Risk':     return 'Project is at high risk. Multiple critical upgrades are required.';
    case 'Critical Risk': return 'Project is at critical risk. Emergency upgrades must be performed immediately.';
    default:              return 'Security review completed. Please review findings above.';
  }
}
