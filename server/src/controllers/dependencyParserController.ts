import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { parseManifest, detectManifestType } from '../services/parsers';

const UPLOADS_DIR = path.join(__dirname, '../../uploads');

/**
 * @desc    Parse an uploaded dependency manifest and return extracted dependencies
 * @route   GET /api/parse/:filename
 * @access  Private
 *
 * :filename — the stored filename returned by POST /api/upload
 *             e.g. "1719300000-package.json"
 */
export const parseDependencies = async (req: Request, res: Response): Promise<any> => {
  const { filename } = req.params;

  // Basic path traversal guard — filename must not contain directory separators
  if (!filename || filename.includes('/') || filename.includes('..') || filename.includes('\\')) {
    return res.status(400).json({
      success: false,
      message: 'Invalid filename.',
    });
  }

  const filePath = path.join(UPLOADS_DIR, filename);

  // Ensure the resolved path is still inside the uploads directory
  if (!filePath.startsWith(UPLOADS_DIR)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid filename.',
    });
  }

  // Check file exists
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      success: false,
      message: `File not found: ${filename}`,
    });
  }

  // Detect manifest type before reading (fast, no I/O)
  let manifestType: string;
  try {
    manifestType = detectManifestType(filename);
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }

  // Read file
  let content: string;
  try {
    content = fs.readFileSync(filePath, 'utf-8');
  } catch {
    return res.status(500).json({
      success: false,
      message: 'Failed to read the uploaded file.',
    });
  }

  // Parse
  try {
    const dependencies = parseManifest(filename, content);

    return res.status(200).json({
      success: true,
      filename,
      manifestType,
      dependencyCount: dependencies.length,
      dependencies,
    });
  } catch (err: any) {
    return res.status(422).json({
      success: false,
      message: err.message || 'Failed to parse dependency file.',
    });
  }
};
