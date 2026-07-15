import { Request, Response } from 'express';

/**
 * @desc    Upload dependency manifest file
 * @route   POST /api/upload
 * @access  Private
 */
export const uploadFile = async (req: Request, res: Response): Promise<any> => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Missing file',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'File uploaded successfully',
      fileName: req.file.filename,
      filePath: `/uploads/${req.file.filename}`,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Server error during file upload',
    });
  }
};
