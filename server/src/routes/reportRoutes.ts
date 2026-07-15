import { Router } from 'express';
import { listReports, getReportById } from '../controllers/reportController';
import { protect } from './auth';

const router = Router();

router.use(protect);

/**
 * @route  GET /api/reports
 * @desc   List all reports for the logged-in user (paginated)
 * @query  page, limit, search, sort, order, from, to
 */
router.get('/', listReports);

/**
 * @route  GET /api/reports/:reportId
 * @desc   Return a full stored report
 */
router.get('/:reportId', getReportById);

export default router;
