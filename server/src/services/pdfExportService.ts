import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { IScanResult } from '../models/ScanResult';
import { IReportData } from '../types';

// ─── Colour palette ───────────────────────────────────────────────────────────
const C = {
  primary:   '#4f46e5', // indigo-600
  danger:    '#ef4444',
  warning:   '#f59e0b',
  success:   '#10b981',
  muted:     '#6b7280',
  dark:      '#111827',
  light:     '#f9fafb',
  border:    '#e5e7eb',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function severityColor(sev: string): string {
  switch (sev?.toUpperCase()) {
    case 'CRITICAL': return C.danger;
    case 'HIGH':     return '#f97316';
    case 'MEDIUM':   return C.warning;
    case 'LOW':      return C.success;
    default:         return C.muted;
  }
}

function drawHRule(doc: PDFKit.PDFDocument, y?: number): void {
  const yPos = y ?? doc.y;
  doc.moveTo(50, yPos).lineTo(doc.page.width - 50, yPos)
    .strokeColor(C.border).lineWidth(0.5).stroke();
}

function sectionHeader(doc: PDFKit.PDFDocument, title: string): void {
  doc.moveDown(0.8);
  doc.font('Helvetica-Bold').fontSize(13).fillColor(C.primary).text(title);
  drawHRule(doc);
  doc.moveDown(0.4);
  doc.font('Helvetica').fontSize(10).fillColor(C.dark);
}

function kv(doc: PDFKit.PDFDocument, key: string, value: string | number): void {
  doc.font('Helvetica-Bold').fontSize(10).fillColor(C.muted).text(`${key}:  `, { continued: true });
  doc.font('Helvetica').fillColor(C.dark).text(String(value));
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Streams a professional PDF report directly into the Express response.
 */
export function streamPdfReport(
  res: Response,
  scan: IScanResult,
  report: IReportData
): void {
  const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="vulnsight-report-${scan._id}.pdf"`
  );

  doc.pipe(res);

  // ── Cover page ─────────────────────────────────────────────────────────────
  doc.rect(0, 0, doc.page.width, 180).fill(C.primary);

  doc.fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(28)
    .text('VulnSight', 50, 60);

  doc.fontSize(14)
    .font('Helvetica')
    .text('Security Scan Report', 50, 100);

  doc.fontSize(11)
    .text(`Project: ${scan.projectName}`, 50, 130)
    .text(`Generated: ${new Date().toUTCString()}`, 50, 148);

  doc.fillColor(C.dark).moveDown(4);

  // ── Risk score badge ───────────────────────────────────────────────────────
  const badgeColor =
    scan.riskScore >= 75 ? C.success :
    scan.riskScore >= 50 ? C.warning : C.danger;

  doc.roundedRect(50, doc.y, 160, 60, 8).fill(badgeColor);
  doc.fillColor('#ffffff')
    .font('Helvetica-Bold').fontSize(32)
    .text(String(scan.riskScore), 50, doc.y - 52, { width: 160, align: 'center' });
  doc.fontSize(11)
    .text('Risk Score', 50, doc.y - 18, { width: 160, align: 'center' });

  doc.fillColor(C.dark).moveDown(1);

  // ── Section 1: Executive Summary ──────────────────────────────────────────
  sectionHeader(doc, '1. Executive Summary');
  kv(doc, 'Security Status', scan.securityStatus);
  kv(doc, 'Risk Score', scan.riskScore);
  kv(doc, 'Verdict', String((report.executiveSummary as any).overallVerdict));
  doc.moveDown(0.5);

  const findings = (report.executiveSummary as any).keyFindings as string[];
  findings.forEach((f) => {
    doc.font('Helvetica').fontSize(10).fillColor(C.dark).text(`• ${f}`, { indent: 10 });
  });

  // ── Section 2: Scan Metadata ───────────────────────────────────────────────
  sectionHeader(doc, '2. Scan Metadata');
  kv(doc, 'Scan ID',   String(scan._id));
  kv(doc, 'File',      scan.fileName);
  kv(doc, 'Ecosystem', scan.fileType);
  kv(doc, 'Scan Date', scan.scanDate.toUTCString());
  kv(doc, 'Status',    scan.scanStatus);

  // ── Section 3: Dependency Overview ────────────────────────────────────────
  sectionHeader(doc, '3. Dependency Overview');
  const depOv = report.dependencyOverview as any;
  kv(doc, 'Total Dependencies',  depOv.totalDependencies);
  kv(doc, 'Vulnerable Packages', depOv.vulnerablePackages);
  kv(doc, 'Safe Packages',       depOv.safePackages);
  kv(doc, 'Vulnerability Rate',  depOv.vulnerabilityRate);

  // ── Section 4: Vulnerability Summary ──────────────────────────────────────
  sectionHeader(doc, '4. Vulnerability Summary');
  kv(doc, 'Total Vulnerabilities', scan.criticalCount + scan.highCount + scan.mediumCount + scan.lowCount);
  kv(doc, 'Critical', scan.criticalCount);
  kv(doc, 'High',     scan.highCount);
  kv(doc, 'Medium',   scan.mediumCount);
  kv(doc, 'Low',      scan.lowCount);

  // ── Section 5: CVE Analysis ────────────────────────────────────────────────
  sectionHeader(doc, '5. CVE Analysis');

  const cves = report.cveAnalysis as any[];
  if (cves.length === 0) {
    doc.text('No CVEs found.');
  } else {
    cves.slice(0, 50).forEach((cve, i) => {  // cap at 50 rows for PDF size
      if (doc.y > doc.page.height - 100) doc.addPage();

      doc.font('Helvetica-Bold').fontSize(10)
        .fillColor(severityColor(cve.severity))
        .text(`[${cve.severity}] ${cve.cveId ?? cve.osvId}`, { continued: false });

      doc.font('Helvetica').fontSize(9).fillColor(C.muted)
        .text(`Package: ${cve.package} v${cve.version}  |  Fix: ${cve.fixedVersions?.join(', ') || 'N/A'}`,
          { indent: 10 });

      doc.fillColor(C.dark).fontSize(9)
        .text(cve.summary?.slice(0, 160) ?? '', { indent: 10 });

      if (i < cves.length - 1) doc.moveDown(0.3);
    });
  }

  // ── Section 6: Recommendations ────────────────────────────────────────────
  sectionHeader(doc, '6. Recommendations');

  const recs = report.recommendations;
  if (recs.length === 0) {
    doc.text('No recommendations — all dependencies are safe.');
  } else {
    recs.slice(0, 30).forEach((rec) => {
      if (doc.y > doc.page.height - 80) doc.addPage();

      doc.font('Helvetica-Bold').fontSize(10)
        .fillColor(severityColor(rec.priority))
        .text(`[${rec.priority}] ${rec.package}`);

      doc.font('Helvetica').fontSize(9).fillColor(C.dark)
        .text(
          `  ${rec.currentVersion} → ${rec.recommendedVersion ?? 'latest'}  |  ${rec.recommendation}`,
          { indent: 10 }
        );
    });
  }

  // ── Section 7: Security Conclusion ────────────────────────────────────────
  sectionHeader(doc, '7. Security Conclusion');
  const conc = report.securityConclusion as any;
  doc.font('Helvetica').fontSize(10).fillColor(C.dark).text(conc.summary);
  doc.moveDown(0.5);

  if (conc.immediateActions?.length > 0) {
    doc.font('Helvetica-Bold').fontSize(10).text('Immediate Actions:');
    conc.immediateActions.forEach((a: string) => {
      doc.font('Helvetica').fontSize(9).text(`• ${a}`, { indent: 10 });
    });
  }

  // ── Footer on every page ───────────────────────────────────────────────────
  const totalPages = (doc as any).bufferedPageRange().count;
  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor(C.muted)
      .text(
        `VulnSight Security Report  |  Page ${i + 1} of ${totalPages}  |  Confidential`,
        50,
        doc.page.height - 30,
        { align: 'center', width: doc.page.width - 100 }
      );
  }

  doc.end();
}
