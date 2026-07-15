import { Request, Response } from 'express';
import { ScanResult } from '../models/ScanResult';
import { generateRecommendations } from '../services/recommendationService';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

/**
 * @desc    Return remediation recommendations for a scan
 * @route   GET /api/scans/:scanId/recommendations
 * @access  Private
 */
export const getRecommendations = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await ScanResult.findById(scanId).select('userId results').lean();

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }
    if (scan.userId.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const recommendations = generateRecommendations(scan.results as any);

    return res.status(200).json({
      success: true,
      scanId,
      count: recommendations.length,
      recommendations,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to generate recommendations: ${err.message}`,
    });
  }
};
