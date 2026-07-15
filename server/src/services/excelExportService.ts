import ExcelJS from 'exceljs';
import { Response } from 'express';
import { IScanResult } from '../models/ScanResult';
import { IReportData } from '../types';

// ─── Style helpers ────────────────────────────────────────────────────────────

const SEVERITY_FILLS: Record<string, Partial<ExcelJS.Fill>> = {
  CRITICAL: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEF4444' } },
  HIGH:     { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF97316' } },
  MEDIUM:   { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF59E0B' } },
  LOW:      { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF10B981' } },
  UNKNOWN:  { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6B7280' } },
};

function headerStyle(ws: ExcelJS.Worksheet, row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
    };
  });
  row.height = 22;
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Streams a multi-sheet Excel workbook directly into the Express response.
 *
 * Sheet 1: Summary     – scan KPIs
 * Sheet 2: Vulnerabilities – full CVE table
 * Sheet 3: Recommendations – per-package upgrade guidance
 */
export async function streamExcelReport(
  res: Response,
  scan: IScanResult,
  report: IReportData
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VulnSight';
  wb.created = new Date();
  wb.subject = `Security Report – ${scan.projectName}`;

  // ── Sheet 1: Summary ───────────────────────────────────────────────────────
  const sumSheet = wb.addWorksheet('Summary');
  sumSheet.columns = [
    { key: 'metric', width: 30 },
    { key: 'value',  width: 40 },
  ];

  const sumTitle = sumSheet.addRow(['VulnSight – Security Summary', '']);
  sumTitle.font = { bold: true, size: 14, color: { argb: 'FF4F46E5' } };
  sumSheet.mergeCells('A1:B1');
  sumSheet.addRow([]);

  const sumData: [string, string | number][] = [
    ['Project Name',         scan.projectName],
    ['Scan Date',            scan.scanDate.toUTCString()],
    ['File',                 scan.fileName],
    ['Ecosystem',            scan.fileType],
    ['Scan Status',          scan.scanStatus],
    ['Risk Score',           scan.riskScore],
    ['Security Status',      scan.securityStatus],
    ['Total Dependencies',   scan.totalDependencies],
    ['Vulnerable Packages',  scan.vulnerablePackages],
    ['Critical CVEs',        scan.criticalCount],
    ['High CVEs',            scan.highCount],
    ['Medium CVEs',          scan.mediumCount],
    ['Low CVEs',             scan.lowCount],
  ];

  sumData.forEach(([metric, value]) => {
    const row = sumSheet.addRow({ metric, value });
    row.getCell('metric').font = { bold: true };
    row.getCell('value').alignment = { horizontal: 'left' };
  });

  // ── Sheet 2: Vulnerabilities ───────────────────────────────────────────────
  const vulnSheet = wb.addWorksheet('Vulnerabilities');
  vulnSheet.columns = [
    { header: 'CVE / OSV ID',     key: 'id',       width: 26 },
    { header: 'Package',          key: 'pkg',      width: 24 },
    { header: 'Version',          key: 'ver',      width: 12 },
    { header: 'Severity',         key: 'sev',      width: 12 },
    { header: 'CVSS Score',       key: 'cvss',     width: 14 },
    { header: 'Summary',          key: 'summary',  width: 50 },
    { header: 'Fixed Versions',   key: 'fixed',    width: 20 },
    { header: 'Reference',        key: 'ref',      width: 40 },
    { header: 'Published',        key: 'pub',      width: 16 },
  ];

  headerStyle(vulnSheet, vulnSheet.getRow(1));

  const cves = report.cveAnalysis as any[];
  cves.forEach((cve) => {
    const row = vulnSheet.addRow({
      id:      cve.cveId ?? cve.osvId,
      pkg:     cve.package,
      ver:     cve.version,
      sev:     cve.severity,
      cvss:    cve.cvssScore ?? 'N/A',
      summary: cve.summary,
      fixed:   (cve.fixedVersions ?? []).join(', ') || 'N/A',
      ref:     cve.referenceUrl ?? '',
      pub:     cve.published ?? '',
    });

    const sevFill = SEVERITY_FILLS[cve.severity?.toUpperCase()] ?? SEVERITY_FILLS.UNKNOWN;
    row.getCell('sev').fill = sevFill as ExcelJS.Fill;
    row.getCell('sev').font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.getCell('sev').alignment = { horizontal: 'center' };
    row.getCell('summary').alignment = { wrapText: true };
    row.height = 30;
  });

  // ── Sheet 3: Recommendations ───────────────────────────────────────────────
  const recSheet = wb.addWorksheet('Recommendations');
  recSheet.columns = [
    { header: 'Package',              key: 'pkg',     width: 24 },
    { header: 'Current Version',      key: 'curr',    width: 18 },
    { header: 'Recommended Version',  key: 'rec',     width: 22 },
    { header: 'Ecosystem',            key: 'eco',     width: 12 },
    { header: 'Priority',             key: 'pri',     width: 12 },
    { header: 'Action',               key: 'action',  width: 24 },
    { header: 'Risk Reduction',       key: 'risk',    width: 45 },
    { header: 'CVE IDs',              key: 'cves',    width: 35 },
  ];

  headerStyle(recSheet, recSheet.getRow(1));

  report.recommendations.forEach((rec) => {
    const row = recSheet.addRow({
      pkg:    rec.package,
      curr:   rec.currentVersion,
      rec:    rec.recommendedVersion ?? 'latest',
      eco:    rec.ecosystem,
      pri:    rec.priority,
      action: rec.recommendation,
      risk:   rec.riskReduction,
      cves:   rec.vulnerabilityIds.join(', '),
    });

    const sevFill = SEVERITY_FILLS[rec.priority?.toUpperCase()] ?? SEVERITY_FILLS.UNKNOWN;
    row.getCell('pri').fill = sevFill as ExcelJS.Fill;
    row.getCell('pri').font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.getCell('pri').alignment = { horizontal: 'center' };
    row.getCell('risk').alignment = { wrapText: true };
    row.height = 28;
  });

  // ── Stream ─────────────────────────────────────────────────────────────────
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="vulnsight-report-${scan._id}.xlsx"`
  );

  await wb.xlsx.write(res);
  res.end();
}
