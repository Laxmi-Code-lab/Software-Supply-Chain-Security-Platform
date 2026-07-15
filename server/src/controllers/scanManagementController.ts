import { Request, Response } from 'express';
import { ScanResult } from '../models/ScanResult';
import { Report } from '../models/Report';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

/**
 * @desc    Delete a scan and its associated report (owner only)
 * @route   DELETE /api/scans/:scanId
 * @access  Private
 */
export const deleteScan = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id?.toString();
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await ScanResult.findById(scanId).select('userId').lean();

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }
    if (scan.userId.toString() !== userId) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Delete scan + any associated reports in parallel
    await Promise.all([
      ScanResult.findByIdAndDelete(scanId),
      Report.deleteMany({ scanId }),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Scan and associated reports deleted successfully.',
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to delete scan: ${err.message}`,
    });
  }
};
