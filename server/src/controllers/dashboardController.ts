import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ScanResult } from '../models/ScanResult';

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Safely converts req.user._id to a Mongoose ObjectId. */
function userObjectId(req: Request): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId((req as any).user._id.toString());
}

// ─── GET /api/dashboard/summary ──────────────────────────────────────────────

/**
 * @desc    Aggregate top-level KPIs for the logged-in user
 * @route   GET /api/dashboard/summary
 * @access  Private
 *
 * Returns:
 *   totalScans          – number of completed scans
 *   totalDependencies   – sum of all dependencies scanned
 *   vulnerablePackages  – sum of all vulnerable packages found
 *   activeCVEs          – total individual vulnerability entries
 *   averageRiskScore    – mean risk score across all scans (0–100)
 */
export const getDashboardSummary = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const [result] = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      {
        $group: {
          _id: null,
          totalScans:         { $sum: 1 },
          totalDependencies:  { $sum: '$totalDependencies' },
          vulnerablePackages: { $sum: '$vulnerablePackages' },
          // activeCVEs = sum of (critical + high + medium + low) per scan
          activeCVEs: {
            $sum: {
              $add: ['$criticalCount', '$highCount', '$mediumCount', '$lowCount'],
            },
          },
          averageRiskScore: { $avg: '$riskScore' },
        },
      },
      {
        $project: {
          _id: 0,
          totalScans: 1,
          totalDependencies: 1,
          vulnerablePackages: 1,
          activeCVEs: 1,
          averageRiskScore: { $round: ['$averageRiskScore', 1] },
        },
      },
    ]);

    // Return zeroed summary when the user has no scans yet
    return res.status(200).json({
      success: true,
      summary: result ?? {
        totalScans: 0,
        totalDependencies: 0,
        vulnerablePackages: 0,
        activeCVEs: 0,
        averageRiskScore: 0,
      },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load dashboard summary: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/risk-overview ────────────────────────────────────────

/**
 * @desc    Aggregate total vulnerability counts by severity across all user scans
 * @route   GET /api/dashboard/risk-overview
 * @access  Private
 *
 * Returns:
 *   critical / high / medium / low  – cumulative counts across every scan
 */
export const getRiskOverview = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const [result] = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      {
        $group: {
          _id: null,
          critical: { $sum: '$criticalCount' },
          high:     { $sum: '$highCount' },
          medium:   { $sum: '$mediumCount' },
          low:      { $sum: '$lowCount' },
        },
      },
      { $project: { _id: 0, critical: 1, high: 1, medium: 1, low: 1 } },
    ]);

    return res.status(200).json({
      success: true,
      riskOverview: result ?? { critical: 0, high: 0, medium: 0, low: 0 },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load risk overview: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/trends ────────────────────────────────────────────────

/**
 * @desc    Return daily risk score trend for the last 30 days
 * @route   GET /api/dashboard/trends
 * @access  Private
 *
 * Groups by calendar day (UTC), averages the risk score per day,
 * returns results sorted oldest → newest.
 *
 * Returns:
 *   [ { date: "2025-06-01", riskScore: 72 }, ... ]
 */
export const getTrends = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    // Last 30 days window
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - 29);
    since.setUTCHours(0, 0, 0, 0);

    const trends = await ScanResult.aggregate([
      {
        $match: {
          userId,
          scanStatus: 'COMPLETED',
          scanDate: { $gte: since },
        },
      },
      {
        $group: {
          _id: {
            year:  { $year:  '$scanDate' },
            month: { $month: '$scanDate' },
            day:   { $dayOfMonth: '$scanDate' },
          },
          riskScore: { $avg: '$riskScore' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } },
      {
        $project: {
          _id: 0,
          date: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: {
                $dateFromParts: {
                  year:  '$_id.year',
                  month: '$_id.month',
                  day:   '$_id.day',
                },
              },
            },
          },
          riskScore: { $round: ['$riskScore', 1] },
        },
      },
    ]);

    return res.status(200).json({ success: true, trends });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load trends: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/recent-scans ─────────────────────────────────────────

/**
 * @desc    Return the 10 most recent completed scans for the logged-in user
 * @route   GET /api/dashboard/recent-scans
 * @access  Private
 *
 * Returns lightweight scan cards — no full results array.
 */
export const getRecentScans = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const scans = await ScanResult.find({ userId, scanStatus: 'COMPLETED' })
      .select(
        '_id projectName fileName fileType scanDate ' +
        'totalDependencies vulnerablePackages ' +
        'criticalCount highCount mediumCount lowCount ' +
        'riskScore securityStatus createdAt'
      )
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    return res.status(200).json({ success: true, recentScans: scans });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load recent scans: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/severity-distribution ────────────────────────────────

/**
 * @desc    Return total vulnerability counts by severity (alias of risk-overview)
 * @route   GET /api/dashboard/severity-distribution
 * @access  Private
 *
 * Returns the same shape as risk-overview but under the key
 * "severityDistribution" so the frontend can consume it separately
 * for chart rendering.
 */
export const getSeverityDistribution = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const [result] = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      {
        $group: {
          _id: null,
          critical: { $sum: '$criticalCount' },
          high:     { $sum: '$highCount' },
          medium:   { $sum: '$mediumCount' },
          low:      { $sum: '$lowCount' },
        },
      },
      { $project: { _id: 0, critical: 1, high: 1, medium: 1, low: 1 } },
    ]);

    return res.status(200).json({
      success: true,
      severityDistribution: result ?? { critical: 0, high: 0, medium: 0, low: 0 },
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load severity distribution: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/recent-vulnerabilities ───────────────────────────────

/**
 * @desc    Return the 10 most recent individual CVEs across all user scans
 * @route   GET /api/dashboard/recent-vulnerabilities
 * @access  Private
 */
export const getRecentVulnerabilities = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const vulns = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      { $sort: { scanDate: -1 } },
      { $limit: 20 },                          // look in last 20 scans
      { $unwind: '$results' },
      { $unwind: '$results.vulnerabilities' },
      {
        $project: {
          _id: 0,
          scanId: '$_id',
          projectName: 1,
          scanDate: 1,
          package:    '$results.package',
          version:    '$results.version',
          vulnId:     '$results.vulnerabilities.id',
          aliases:    '$results.vulnerabilities.aliases',
          summary:    '$results.vulnerabilities.summary',
          severity:   '$results.vulnerabilities.severity',
          published:  '$results.vulnerabilities.published',
        },
      },
      { $sort: { published: -1 } },
      { $limit: 10 },
    ]);

    return res.status(200).json({ success: true, recentVulnerabilities: vulns });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load recent vulnerabilities: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/risk-trend ───────────────────────────────────────────

/**
 * @desc    Alias of /trends — kept for frontend compatibility
 * @route   GET /api/dashboard/risk-trend
 * @access  Private
 * NOTE: handler is getTrends (already defined above), wired in dashboardRoutes.ts
 */

// ─── GET /api/dashboard/top-vulnerable-packages ──────────────────────────────

/**
 * @desc    Return the top 10 most frequently vulnerable packages across all scans
 * @route   GET /api/dashboard/top-vulnerable-packages
 * @access  Private
 */
export const getTopVulnerablePackages = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const packages = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      { $unwind: '$results' },
      {
        $group: {
          _id: '$results.package',
          ecosystem:       { $first: '$results.ecosystem' },
          occurrences:     { $sum: 1 },
          totalVulns:      { $sum: { $size: '$results.vulnerabilities' } },
          latestVersion:   { $last: '$results.version' },
        },
      },
      { $sort: { totalVulns: -1, occurrences: -1 } },
      { $limit: 10 },
      {
        $project: {
          _id: 0,
          package:       '$_id',
          ecosystem:     1,
          occurrences:   1,
          totalVulns:    1,
          latestVersion: 1,
        },
      },
    ]);

    return res.status(200).json({ success: true, topVulnerablePackages: packages });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load top vulnerable packages: ${err.message}`,
    });
  }
};

// ─── GET /api/dashboard/project-summary ──────────────────────────────────────

/**
 * @desc    Return per-project latest scan summary (one row per unique projectName)
 * @route   GET /api/dashboard/project-summary
 * @access  Private
 */
export const getProjectSummary = async (req: Request, res: Response): Promise<any> => {
  try {
    const userId = userObjectId(req);

    const projects = await ScanResult.aggregate([
      { $match: { userId, scanStatus: 'COMPLETED' } },
      { $sort: { scanDate: -1 } },
      {
        $group: {
          _id:               '$projectName',
          latestScanId:      { $first: '$_id' },
          latestScanDate:    { $first: '$scanDate' },
          riskScore:         { $first: '$riskScore' },
          securityStatus:    { $first: '$securityStatus' },
          vulnerablePackages:{ $first: '$vulnerablePackages' },
          totalDependencies: { $first: '$totalDependencies' },
          criticalCount:     { $first: '$criticalCount' },
          highCount:         { $first: '$highCount' },
          scanCount:         { $sum: 1 },
        },
      },
      { $sort: { latestScanDate: -1 } },
      {
        $project: {
          _id: 0,
          projectName:       '$_id',
          latestScanId:      1,
          latestScanDate:    1,
          riskScore:         1,
          securityStatus:    1,
          vulnerablePackages:1,
          totalDependencies: 1,
          criticalCount:     1,
          highCount:         1,
          scanCount:         1,
        },
      },
    ]);

    return res.status(200).json({ success: true, projects });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to load project summary: ${err.message}`,
    });
  }
};
