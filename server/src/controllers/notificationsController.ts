import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ScanResult } from '../models/ScanResult';

// ─── Types ────────────────────────────────────────────────────────────────────

type NotificationSeverity = 'info' | 'warning' | 'critical';

interface Notification {
  title:     string;
  message:   string;
  timestamp: string;
  severity:  NotificationSeverity;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Derives a notification severity from a scan document.
 *
 * critical — any critical CVEs found
 * warning  — any high CVEs found (but no critical), or scan failed
 * info     — clean scan or informational event
 */
function scanToSeverity(scan: {
  criticalCount: number;
  highCount: number;
  scanStatus: string;
}): NotificationSeverity {
  if (scan.scanStatus === 'FAILED') return 'warning';
  if (scan.criticalCount > 0)       return 'critical';
  if (scan.highCount > 0)           return 'warning';
  return 'info';
}

/**
 * Builds a human-readable title and message from a scan document.
 */
function scanToNotification(scan: {
  projectName:       string;
  criticalCount:     number;
  highCount:         number;
  mediumCount:       number;
  lowCount:          number;
  totalDependencies: number;
  vulnerablePackages:number;
  riskScore:         number;
  securityStatus:    string;
  scanStatus:        string;
  createdAt:         Date;
}): Notification {
  const severity  = scanToSeverity(scan);
  const timestamp = scan.createdAt.toISOString();

  if (scan.scanStatus === 'FAILED') {
    return {
      title:     `Scan failed — ${scan.projectName}`,
      message:   `The scan for ${scan.projectName} did not complete successfully.`,
      timestamp,
      severity:  'warning',
    };
  }

  const totalVulns =
    scan.criticalCount + scan.highCount + scan.mediumCount + scan.lowCount;

  if (totalVulns === 0) {
    return {
      title:    `Scan complete — ${scan.projectName}`,
      message:  `${scan.totalDependencies} dependencies scanned. No vulnerabilities found. Risk score: ${scan.riskScore}/100.`,
      timestamp,
      severity: 'info',
    };
  }

  // Build a concise severity summary (only mention non-zero counts)
  const parts: string[] = [];
  if (scan.criticalCount > 0) parts.push(`${scan.criticalCount} critical`);
  if (scan.highCount     > 0) parts.push(`${scan.highCount} high`);
  if (scan.mediumCount   > 0) parts.push(`${scan.mediumCount} medium`);
  if (scan.lowCount      > 0) parts.push(`${scan.lowCount} low`);

  return {
    title:    `${scan.vulnerablePackages} vulnerable package${scan.vulnerablePackages > 1 ? 's' : ''} — ${scan.projectName}`,
    message:  `Found ${parts.join(', ')} vulnerabilities across ${scan.totalDependencies} dependencies. Risk score: ${scan.riskScore}/100 (${scan.securityStatus}).`,
    timestamp,
    severity,
  };
}

// ─── GET /api/notifications ───────────────────────────────────────────────────

/**
 * @desc    Return the 5 most recent scan events as notifications
 * @route   GET /api/notifications
 * @access  Private
 *
 * Each notification is derived in-memory from existing ScanResult documents —
 * no separate Notification model is needed.
 *
 * Response shape:
 * {
 *   success: true,
 *   count: number,
 *   notifications: [
 *     { title, message, timestamp, severity }
 *   ]
 * }
 */
export const getNotifications = async (req: Request, res: Response): Promise<any> => {
  const userId = new mongoose.Types.ObjectId((req as any).user._id.toString());

  try {
    const recentScans = await ScanResult.find({ userId })
      .select(
        'projectName criticalCount highCount mediumCount lowCount ' +
        'totalDependencies vulnerablePackages riskScore securityStatus ' +
        'scanStatus createdAt'
      )
      .sort({ createdAt: -1 })
      .limit(5)
      .lean();

    const notifications: Notification[] = recentScans.map(scan =>
      scanToNotification({
        projectName:        scan.projectName,
        criticalCount:      scan.criticalCount,
        highCount:          scan.highCount,
        mediumCount:        scan.mediumCount,
        lowCount:           scan.lowCount,
        totalDependencies:  scan.totalDependencies,
        vulnerablePackages: scan.vulnerablePackages,
        riskScore:          scan.riskScore,
        securityStatus:     scan.securityStatus,
        scanStatus:         scan.scanStatus,
        createdAt:          scan.createdAt,
      })
    );

    return res.status(200).json({
      success: true,
      count:   notifications.length,
      notifications,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load notifications: ${err.message}`,
    });
  }
};
