import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { parseManifest, detectManifestType } from '../services/parsers';
import { scanWithOSV } from '../services/osvService';
import { ecosystemToFileType } from '../services/severityClassifier';
import { calculateRisk } from '../services/riskEngine';
import { ScanResult } from '../models/ScanResult';

const UPLOADS_DIR = path.join(__dirname, '../../uploads');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Derives a human-readable project name from the original filename. */
function projectNameFromFile(filename: string): string {
  // Strip the leading timestamp prefix added by multer: "1719300000-package.json"
  return filename.replace(/^\d+-/, '') || filename;
}

/**
 * Deletes an uploaded file from disk after it has been fully processed.
 * Failure is non-fatal: the error is logged but never propagated to the caller,
 * so a failed deletion never breaks a successful scan response.
 */
async function deleteUploadedFile(filePath: string, filename: string): Promise<void> {
  try {
    await fs.promises.unlink(filePath);
    console.log(`[scan] Deleted uploaded file: ${filename}`);
  } catch (err: any) {
    // ENOENT = file already gone — not a real error
    if (err.code !== 'ENOENT') {
      console.error(`[scan] Failed to delete uploaded file "${filename}": ${err.message}`);
    }
  }
}

/**
 * Emits a structured JSON log line to stdout.
 * Using JSON makes it trivially parseable by log aggregators (Datadog, CloudWatch, etc.).
 *
 * Example output:
 * [scan] {"event":"SCAN_COMPLETE","project":"package.json","durationMs":1423,...}
 */
function scanLog(event: string, fields: Record<string, unknown>): void {
  const entry = JSON.stringify({
    event,
    timestamp: new Date().toISOString(),
    ...fields,
  });
  console.log(`[scan] ${entry}`);
}

// ─── POST /api/scan/:filename ─────────────────────────────────────────────────

/**
 * @desc    Parse uploaded manifest, scan with OSV, store result, return scan ID
 * @route   POST /api/scan/:filename
 * @access  Private
 */
export const scanDependencies = async (req: Request, res: Response): Promise<any> => {
  const { filename } = req.params;
  const userId = (req as any).user?._id;

  // ── 1. Input validation ────────────────────────────────────────────────────
  if (!filename || filename.includes('/') || filename.includes('..') || filename.includes('\\')) {
    return res.status(400).json({ success: false, message: 'Invalid filename.' });
  }

  const filePath = path.join(UPLOADS_DIR, filename);

  if (!filePath.startsWith(UPLOADS_DIR)) {
    return res.status(400).json({ success: false, message: 'Invalid filename.' });
  }

  // ── 2. File existence ──────────────────────────────────────────────────────
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      success: false,
      message: `File not found: ${filename}. Upload the file first via POST /api/upload.`,
    });
  }

  // ── 3. Detect manifest type ────────────────────────────────────────────────
  let manifestType: string;
  try {
    manifestType = detectManifestType(filename);
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err.message });
  }

  const projectName = projectNameFromFile(filename);
  const scanStart   = Date.now();

  scanLog('SCAN_START', {
    project:  projectName,
    filename,
    manifest: manifestType,
    userId:   String(userId),
  });

  // ── 4. Read file ───────────────────────────────────────────────────────────
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf-8');
  } catch {
    return res.status(500).json({ success: false, message: 'Failed to read the uploaded file.' });
  }

  // ── 5. Parse dependencies ──────────────────────────────────────────────────
  let dependencies;
  try {
    dependencies = parseManifest(filename, content);
  } catch (err: any) {
    scanLog('PARSE_ERROR', {
      project:    projectName,
      filename,
      durationMs: Date.now() - scanStart,
      error:      (err as Error).message,
    });
    return res.status(422).json({
      success: false,
      message: `Failed to parse ${manifestType}: ${err.message}`,
    });
  }

  scanLog('PARSE_COMPLETE', {
    project:          projectName,
    filename,
    dependenciesFound: dependencies.length,
    durationMs:       Date.now() - scanStart,
  });

  // Handle empty manifest — store a COMPLETED scan with zero counts
  if (dependencies.length === 0) {
    try {
      const scan = await ScanResult.create({
        userId,
        projectName: projectNameFromFile(filename),
        fileName: filename,
        fileType: manifestType === 'package.json' ? 'npm'
          : manifestType === 'requirements.txt' ? 'PyPI'
          : 'Maven',
        scanDate: new Date(),
        totalDependencies: 0,
        vulnerablePackages: 0,
        criticalCount: 0,
        highCount: 0,
        mediumCount: 0,
        lowCount: 0,
        scanStatus: 'COMPLETED',
        riskScore: 100,          // no vulnerabilities = perfect score
        securityStatus: 'Excellent',
        results: [],
        allDependencies: [],
      });

      // Parsing and storage succeeded — safe to delete the uploaded file
      await deleteUploadedFile(filePath, filename);

      scanLog('SCAN_COMPLETE', {
        project:              projectName,
        filename,
        dependenciesParsed:   0,
        vulnerabilitiesFound: 0,
        riskScore:            100,
        securityStatus:       'Excellent',
        durationMs:           Date.now() - scanStart,
      });

      return res.status(200).json({
        success: true,
        scanId: scan._id,
        filename,
        manifestType,
        summary: { totalDependencies: 0, vulnerablePackages: 0, totalVulnerabilities: 0 },
        results: [],
        message: 'No dependencies found in the uploaded file.',
      });
    } catch (dbErr: any) {
      return res.status(500).json({
        success: false,
        message: `Scan completed but could not be saved: ${dbErr.message}`,
      });
    }
  }

  // ── 6. OSV scan ────────────────────────────────────────────────────────────
  let results;
  const osvStart = Date.now();
  try {
    results = await scanWithOSV(dependencies);
  } catch (err: any) {
    scanLog('OSV_ERROR', {
      project:           projectName,
      filename,
      dependenciesSent:  dependencies.length,
      osvDurationMs:     Date.now() - osvStart,
      totalDurationMs:   Date.now() - scanStart,
      error:             (err as Error).message,
    });
    return res.status(502).json({
      success: false,
      message: err.message || 'OSV scan failed. Please try again.',
    });
  }

  scanLog('OSV_COMPLETE', {
    project:              projectName,
    filename,
    dependenciesQueried:  dependencies.length,
    vulnerablePackages:   results.length,
    osvDurationMs:        Date.now() - osvStart,
  });

  // ── 7. Calculate risk score ────────────────────────────────────────────────
  const risk = calculateRisk(results);
  const totalVulnerabilities = risk.totalVulnerabilities;

  // Derive fileType from first dependency's ecosystem (all deps in one file share the same)
  const fileType = ecosystemToFileType(dependencies[0]?.ecosystem ?? 'npm');

  // ── 8. Persist to MongoDB ──────────────────────────────────────────────────
  let scan;
  try {
    scan = await ScanResult.create({
      userId,
      projectName: projectNameFromFile(filename),
      fileName: filename,
      fileType,
      scanDate: new Date(),
      totalDependencies: dependencies.length,
      vulnerablePackages: results.length,
      criticalCount:  risk.criticalCount,
      highCount:      risk.highCount,
      mediumCount:    risk.mediumCount,
      lowCount:       risk.lowCount,
      scanStatus:     'COMPLETED',
      riskScore:      risk.riskScore,
      securityStatus: risk.securityStatus,
      results,
      allDependencies: dependencies.map(d => ({
        name:      d.name,
        version:   d.version,
        ecosystem: d.ecosystem,
      })),
    });
  } catch (dbErr: any) {
    // Scan succeeded but storage failed.
    // Still delete the file — parsing and OSV scan are done, no point keeping it.
    await deleteUploadedFile(filePath, filename);

    scanLog('SCAN_STORE_FAILED', {
      project:              projectName,
      filename,
      dependenciesParsed:   dependencies.length,
      vulnerabilitiesFound: risk.totalVulnerabilities,
      riskScore:            risk.riskScore,
      durationMs:           Date.now() - scanStart,
      error:                dbErr.message,
    });

    return res.status(207).json({
      success: false,
      warning: `Scan completed but result could not be saved to database: ${dbErr.message}`,
      filename,
      manifestType,
      summary: {
        totalDependencies: dependencies.length,
        vulnerablePackages: results.length,
        totalVulnerabilities,
        criticalCount:  risk.criticalCount,
        highCount:      risk.highCount,
        mediumCount:    risk.mediumCount,
        lowCount:       risk.lowCount,
        riskScore:      risk.riskScore,
        securityStatus: risk.securityStatus,
      },
      results,
    });
  }

  // ── 9. Delete uploaded file — scan is fully complete and persisted ─────────
  await deleteUploadedFile(filePath, filename);

  // ── 10. Structured completion log ──────────────────────────────────────────
  scanLog('SCAN_COMPLETE', {
    project:              projectName,
    filename,
    manifest:             manifestType,
    dependenciesParsed:   dependencies.length,
    vulnerablePackages:   results.length,
    vulnerabilitiesFound: risk.totalVulnerabilities,
    criticalCount:        risk.criticalCount,
    highCount:            risk.highCount,
    mediumCount:          risk.mediumCount,
    lowCount:             risk.lowCount,
    riskScore:            risk.riskScore,
    securityStatus:       risk.securityStatus,
    durationMs:           Date.now() - scanStart,
  });

  // ── 11. Return ─────────────────────────────────────────────────────────────
  return res.status(201).json({
    success: true,
    scanId: scan._id,
    filename,
    manifestType,
    summary: {
      totalDependencies: dependencies.length,
      vulnerablePackages: results.length,
      totalVulnerabilities,
      criticalCount:  risk.criticalCount,
      highCount:      risk.highCount,
      mediumCount:    risk.mediumCount,
      lowCount:       risk.lowCount,
      riskScore:      risk.riskScore,
      securityStatus: risk.securityStatus,
    },
    results,
  });
};

// ─── GET /api/scans ───────────────────────────────────────────────────────────

/**
 * @desc    Get paginated, filtered, sorted scan history for the logged-in user
 * @route   GET /api/scans
 * @access  Private
 *
 * Query params:
 *   page        – page number (default 1)
 *   limit       – results per page (default 10, max 50)
 *   sort        – field to sort by (default createdAt)
 *   order       – asc | desc (default desc)
 *   search      – partial match on projectName (case-insensitive)
 *   status      – COMPLETED | FAILED | PARTIAL
 *   severity    – critical | high | medium | low  (filters scans that have > 0 of that count)
 *   from        – ISO date string — scanDate >= from
 *   to          – ISO date string — scanDate <= to
 */
export const getScanHistory = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;

  // ── Parse query params ────────────────────────────────────────────────────
  const page   = Math.max(1, parseInt(req.query.page  as string) || 1);
  const limit  = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 10));
  const skip   = (page - 1) * limit;
  const sort   = (req.query.sort  as string) || 'createdAt';
  const order  = (req.query.order as string) === 'asc' ? 1 : -1;
  const search   = (req.query.search   as string)?.trim();
  const status   = (req.query.status   as string)?.trim();
  const severity = (req.query.severity as string)?.trim().toLowerCase();
  const from     = req.query.from ? new Date(req.query.from as string) : null;
  const to       = req.query.to   ? new Date(req.query.to   as string) : null;

  // ── Build filter ──────────────────────────────────────────────────────────
  const filter: Record<string, unknown> = { userId };

  if (search)   filter.projectName = { $regex: search, $options: 'i' };
  if (status)   filter.scanStatus  = status.toUpperCase();
  if (severity) {
    const severityField: Record<string, string> = {
      critical: 'criticalCount',
      high:     'highCount',
      medium:   'mediumCount',
      low:      'lowCount',
    };
    const field = severityField[severity];
    if (field) filter[field] = { $gt: 0 };
  }
  if (from || to) {
    const dateFilter: Record<string, Date> = {};
    if (from) dateFilter.$gte = from;
    if (to)   dateFilter.$lte = to;
    filter.scanDate = dateFilter;
  }

  // ── Whitelist sortable fields ──────────────────────────────────────────────
  const SORTABLE = new Set([
    'createdAt', 'scanDate', 'riskScore', 'projectName',
    'criticalCount', 'highCount', 'totalDependencies', 'vulnerablePackages',
  ]);
  const sortField = SORTABLE.has(sort) ? sort : 'createdAt';

  try {
    const [total, scans] = await Promise.all([
      ScanResult.countDocuments(filter),
      ScanResult.find(filter)
        .select(
          '_id projectName fileName fileType scanDate totalDependencies ' +
          'vulnerablePackages criticalCount highCount mediumCount lowCount ' +
          'scanStatus riskScore securityStatus createdAt'
        )
        .sort({ [sortField]: order })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
      scans,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve scan history: ${err.message}`,
    });
  }
};

// ─── GET /api/scans/:scanId ───────────────────────────────────────────────────

/**
 * @desc    Get full details of a single scan (only owner can access)
 * @route   GET /api/scans/:scanId
 * @access  Private
 */
export const getScanById = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;
  const { scanId } = req.params;

  // Basic ObjectId format check to avoid a mongoose cast error
  if (!/^[a-f\d]{24}$/i.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await ScanResult.findById(scanId).lean();

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }

    // Ownership check — users can only view their own scans
    if (scan.userId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view this scan.',
      });
    }

    return res.status(200).json({ success: true, scan });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve scan: ${err.message}`,
    });
  }
};

// ─── GET /api/scans/:scanId/risk ──────────────────────────────────────────────

/**
 * @desc    Return the risk score and security status for a single scan
 * @route   GET /api/scans/:scanId/risk
 * @access  Private
 */
export const getScanRisk = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;
  const { scanId } = req.params;

  if (!/^[a-f\d]{24}$/i.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await ScanResult.findById(scanId)
      .select('userId riskScore securityStatus criticalCount highCount mediumCount lowCount results')
      .lean();

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }

    // Ownership check
    if (scan.userId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to view this scan.',
      });
    }

    // Re-calculate on the fly in case the stored value is stale (e.g. older scans
    // created before the risk engine was introduced that have riskScore=0)
    const storedScore = scan.riskScore ?? 0;
    const needsRecalc = storedScore === 0 && (scan.results?.length ?? 0) > 0;

    if (needsRecalc) {
      const risk = calculateRisk(scan.results as any);

      // Persist the recalculated values so future reads are instant
      await ScanResult.findByIdAndUpdate(scanId, {
        riskScore:      risk.riskScore,
        securityStatus: risk.securityStatus,
        criticalCount:  risk.criticalCount,
        highCount:      risk.highCount,
        mediumCount:    risk.mediumCount,
        lowCount:       risk.lowCount,
      });

      return res.status(200).json({
        success: true,
        scanId,
        riskScore:      risk.riskScore,
        criticalCount:  risk.criticalCount,
        highCount:      risk.highCount,
        mediumCount:    risk.mediumCount,
        lowCount:       risk.lowCount,
        securityStatus: risk.securityStatus,
      });
    }

    return res.status(200).json({
      success: true,
      scanId,
      riskScore:      scan.riskScore,
      criticalCount:  scan.criticalCount,
      highCount:      scan.highCount,
      mediumCount:    scan.mediumCount,
      lowCount:       scan.lowCount,
      securityStatus: (scan as any).securityStatus ?? 'Excellent',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve risk data: ${err.message}`,
    });
  }
};
