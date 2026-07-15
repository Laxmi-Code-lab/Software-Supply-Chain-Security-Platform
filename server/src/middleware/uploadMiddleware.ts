import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';

const uploadDir = path.join(__dirname, '../../uploads');

// Ensure upload directory exists
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const timestamp = Math.floor(Date.now() / 1000);
    cb(null, `${timestamp}-${file.originalname}`);
  },
});

const fileFilter = (req: any, file: any, cb: any) => {
  const allowedFiles = ['package.json', 'requirements.txt', 'pom.xml'];
  if (allowedFiles.includes(file.originalname)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

export const uploadMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const singleUpload = upload.single('file');

  singleUpload(req, res, (err: any) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({
            success: false,
            message: 'File too large',
          });
          return;
        }
        res.status(400).json({
          success: false,
          message: err.message,
        });
        return;
      }

      if (err.message === 'Invalid file type') {
        res.status(400).json({
          success: false,
          message: 'Invalid file type',
        });
        return;
      }

      res.status(400).json({
        success: false,
        message: err.message || 'File upload error',
      });
      return;
    }

    next();
  });
};
