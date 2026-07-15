import { Router } from 'express';
import {
  getScanHistory,
  getScanById,
  getScanRisk,
} from '../controllers/scanController';
import { getRecommendations }  from '../controllers/recommendationController';
import { getDependencyGraph }  from '../controllers/graphController';
import { getReport, exportPdf, exportExcel, exportCycloneDx } from '../controllers/reportController';
import { deleteScan }          from '../controllers/scanManagementController';
import { protect } from './auth';

const router = Router();

// ── Collection ────────────────────────────────────────────────────────────────

/** GET /api/scans  – list scan history */
router.get('/', protect, getScanHistory);

// ── Sub-resource routes (must be before /:scanId to avoid param collision) ────

/** GET /api/scans/:scanId/risk */
router.get('/:scanId/risk', protect, getScanRisk);

/** GET /api/scans/:scanId/recommendations */
router.get('/:scanId/recommendations', protect, getRecommendations);

/** GET /api/scans/:scanId/graph */
router.get('/:scanId/graph', protect, getDependencyGraph);

/** GET /api/scans/:scanId/report */
router.get('/:scanId/report', protect, getReport);

/** GET /api/scans/:scanId/export/pdf */
router.get('/:scanId/export/pdf', protect, exportPdf);

/** GET /api/scans/:scanId/export/excel */
router.get('/:scanId/export/excel', protect, exportExcel);

/** GET /api/scans/:scanId/export/cyclonedx */
router.get('/:scanId/export/cyclonedx', protect, exportCycloneDx);

// ── Single resource ───────────────────────────────────────────────────────────

/** GET /api/scans/:scanId */
router.get('/:scanId', protect, getScanById);

/** DELETE /api/scans/:scanId */
router.delete('/:scanId', protect, deleteScan);

export default router;
