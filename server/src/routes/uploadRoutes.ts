import express from 'express';
import { uploadFile } from '../controllers/uploadController';
import { uploadMiddleware } from '../middleware/uploadMiddleware';
import { protect } from './auth';

const router = express.Router();

// @route   POST /api/upload
// @desc    Upload dependency manifest file (package.json, requirements.txt, pom.xml)
// @access  Private
router.post('/', protect, uploadMiddleware, uploadFile);

export default router;
