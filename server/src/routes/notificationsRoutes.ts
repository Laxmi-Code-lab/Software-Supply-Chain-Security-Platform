import { Router } from 'express';
import { getNotifications } from '../controllers/notificationsController';
import { protect } from './auth';

const router = Router();

/**
 * @route   GET /api/notifications
 * @desc    Return the 5 most recent scan events as notifications for the logged-in user
 * @access  Private
 */
router.get('/', protect, getNotifications);

export default router;
