import { Request, Response } from 'express';
import { ScanResult } from '../models/ScanResult';
import { buildDependencyGraph } from '../services/graphService';

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

/**
 * @desc    Return React Flow graph data for a scan
 * @route   GET /api/scans/:scanId/graph
 * @access  Private
 */
export const getDependencyGraph = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;
  const { scanId } = req.params;

  if (!OBJECT_ID_RE.test(scanId)) {
    return res.status(400).json({ success: false, message: 'Invalid scan ID format.' });
  }

  try {
    const scan = await ScanResult.findById(scanId)
      .select('userId projectName results allDependencies totalDependencies fileType')
      .lean();

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }
    if (scan.userId.toString() !== userId.toString()) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // Prefer the complete allDependencies list (includes safe packages).
    // Fall back to scan.results for older scans that predate the allDependencies field.
    const allDeps = ((scan as any).allDependencies?.length > 0)
      ? (scan as any).allDependencies.map((d: any) => ({
          name:      d.name,
          version:   d.version,
          ecosystem: d.ecosystem,
        }))
      : scan.results.map((r: any) => ({
          name:      r.package,
          version:   r.version,
          ecosystem: r.ecosystem,
        }));

    const graph = buildDependencyGraph(scan.projectName, allDeps, scan.results as any);

    return res.status(200).json({
      success: true,
      scanId,
      projectName: scan.projectName,
      ...graph,
    });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to build dependency graph: ${err.message}`,
    });
  }
};
