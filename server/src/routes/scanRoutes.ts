import { Router } from 'express';
import { scanDependencies } from '../controllers/scanController';
import { protect } from './auth';

const router = Router();

/**
 * @route   POST /api/scan/:filename
 * @desc    Parse manifest → OSV scan → store result → return scan ID + results
 * @access  Private
 *
 * :filename — the stored filename returned by POST /api/upload
 *             e.g. "1719300000-package.json"
 */
router.post('/:filename', protect, scanDependencies);

export default router;
