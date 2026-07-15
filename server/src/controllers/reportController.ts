import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { ScanResult } from '../models/ScanResult';
import { Report } from '../models/Report';
import { buildReport } from '../services/reportService';
import { streamPdfReport } from '../services/pdfExportService';
import { streamExcelReport } from '../services/excelExportService';
import { generateCycloneDxBom } from '../services/cycloneDxService';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function loadOwnedScan(scanId: string, userId: string) {
  const scan = await ScanResult.findById(scanId);
  if (!scan) throw Object.assign(new Error('Scan not found.'), { status: 404 });
  if (scan.userId.toString() !== userId)
    throw Object.assign(new Error('Access denied.'), { status: 403 });
  return scan;
}

// ─── GET /api/scans/:scanId/report ────────────────────────────────────────────

/**
 * @desc    Generate and persist a structured JSON security report for a scan
 * @route   GET /api/scans/:scanId/report
 * @access  Private
 */
export const getReport = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await loadOwnedScan(scanId, userId);
    const reportData = buildReport(scan);

    // Upsert: one report per scan
    const report = await Report.findOneAndUpdate(
      { scanId: scan._id, userId: scan.userId },
      {
        userId: scan.userId,
        scanId: scan._id,
        projectName: scan.projectName,
        reportData,
        generatedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({
      success: true,
      reportId: report._id,
      scanId,
      projectName: scan.projectName,
      generatedAt: report.generatedAt,
      report: reportData,
    });
  } catch (err: any) {
    const status = err.status ?? 500;
    return res.status(status).json({ success: false, message: err.message });
  }
};

// ─── GET /api/scans/:scanId/export/pdf ────────────────────────────────────────

/**
 * @desc    Stream a downloadable PDF report
 * @route   GET /api/scans/:scanId/export/pdf
 * @access  Private
 */
export const exportPdf = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await loadOwnedScan(scanId, userId);
    const reportData = buildReport(scan);
    streamPdfReport(res, scan, reportData);
  } catch (err: any) {
    if (!res.headersSent) {
      const status = err.status ?? 500;
      res.status(status).json({ success: false, message: err.message });
    }
  }
};

// ─── GET /api/scans/:scanId/export/excel ──────────────────────────────────────

/**
 * @desc    Stream a downloadable Excel workbook
 * @route   GET /api/scans/:scanId/export/excel
 * @access  Private
 */
export const exportExcel = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await loadOwnedScan(scanId, userId);
    const reportData = buildReport(scan);
    await streamExcelReport(res, scan, reportData);
  } catch (err: any) {
    if (!res.headersSent) {
      const status = err.status ?? 500;
      res.status(status).json({ success: false, message: err.message });
    }
  }
};

// ─── GET /api/scans/:scanId/export/cyclonedx ──────────────────────────────────

/**
 * @desc    Stream a CycloneDX 1.5 SBOM JSON file
 * @route   GET /api/scans/:scanId/export/cyclonedx
 * @access  Private
 */
export const exportCycloneDx = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await loadOwnedScan(scanId, userId);
    const bom = generateCycloneDxBom(scan);

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="vulnsight-sbom-${scan._id}.cdx.json"`
    );
    return res.status(200).json(bom);
  } catch (err: any) {
    const status = err.status ?? 500;
    return res.status(status).json({ success: false, message: err.message });
  }
};

// ─── GET /api/reports ─────────────────────────────────────────────────────────

/**
 * @desc    List all reports for the logged-in user with pagination/search/sort
 * @route   GET /api/reports
 * @access  Private
 *
 * Query params:
 *   page    (default 1)
 *   limit   (default 10, max 50)
 *   search  – matches projectName
 *   sort    – field name (default createdAt)
 *   order   – asc | desc (default desc)
 *   from    – ISO date string
 *   to      – ISO date string
 */
export const listReports = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;

  const page  = Math.max(1, parseInt(req.query.page  as string) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit as string) || 10));
  const skip  = (page - 1) * limit;

  const search = (req.query.search as string)?.trim();
  const sort   = (req.query.sort  as string) || 'createdAt';
  const order  = (req.query.order as string) === 'asc' ? 1 : -1;
  const from   = req.query.from ? new Date(req.query.from as string) : null;
  const to     = req.query.to   ? new Date(req.query.to   as string) : null;

  try {
    const filter: Record<string, unknown> = { userId };
    if (search) filter.projectName = { $regex: search, $options: 'i' };
    if (from || to) {
      filter.createdAt = {};
      if (from) (filter.createdAt as any).$gte = from;
      if (to)   (filter.createdAt as any).$lte = to;
    }

    const [total, reports] = await Promise.all([
      Report.countDocuments(filter),
      Report.find(filter)
        .select('_id projectName scanId generatedAt createdAt')
        .sort({ [sort]: order })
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
      reports,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to list reports: ${err.message}`,
    });
  }
};

// ─── GET /api/reports/:reportId ───────────────────────────────────────────────

/**
 * @desc    Return full stored report by ID
 * @route   GET /api/reports/:reportId
 * @access  Private
 */
export const getReportById = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { reportId } = req.params;

  if (!OBJECT_ID_RE.test(reportId)) {
    return res.status(400).json({ success: false, message: 'Invalid report ID format.' });
  }

  try {
    const report = await Report.findById(reportId).lean();

    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }
    if (report.userId.toString() !== userId) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    return res.status(200).json({ success: true, report });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve report: ${err.message}`,
    });
  }
};
