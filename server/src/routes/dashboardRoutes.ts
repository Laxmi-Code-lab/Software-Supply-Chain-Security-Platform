import { Router } from 'express';
import {
  getDashboardSummary,
  getRiskOverview,
  getTrends,
  getRecentScans,
  getSeverityDistribution,
  getRecentVulnerabilities,
  getTopVulnerablePackages,
  getProjectSummary,
} from '../controllers/dashboardController';
import { protect } from './auth';

const router = Router();
router.use(protect);

// ── Existing ──────────────────────────────────────────────────────────────────
router.get('/summary',               getDashboardSummary);
router.get('/risk-overview',         getRiskOverview);
router.get('/trends',                getTrends);
router.get('/recent-scans',          getRecentScans);
router.get('/severity-distribution', getSeverityDistribution);

// ── Advanced analytics ────────────────────────────────────────────────────────
router.get('/recent-vulnerabilities', getRecentVulnerabilities);
router.get('/risk-trend',             getTrends);          // alias
router.get('/top-vulnerable-packages',getTopVulnerablePackages);
router.get('/project-summary',        getProjectSummary);

export default router;
