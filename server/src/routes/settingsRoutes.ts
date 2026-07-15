import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settingsController';
import { protect } from './auth';

const router = Router();

/**
 * @route   GET /api/settings
 * @desc    Get current user's settings (creates defaults on first access)
 * @access  Private
 */
router.get('/', protect, getSettings);

/**
 * @route   PATCH /api/settings
 * @desc    Partially update current user's settings
 * @access  Private
 */
router.patch('/', protect, updateSettings);

export default router;
