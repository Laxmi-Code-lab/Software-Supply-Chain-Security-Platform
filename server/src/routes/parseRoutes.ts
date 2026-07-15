import { Router } from 'express';
import { parseDependencies } from '../controllers/dependencyParserController';
import { protect } from './auth';

const router = Router();

/**
 * @route   GET /api/parse/:filename
 * @desc    Parse an uploaded dependency manifest file
 * @access  Private
 *
 * Example: GET /api/parse/1719300000-package.json
 */
router.get('/:filename', protect, parseDependencies);

export default router;
