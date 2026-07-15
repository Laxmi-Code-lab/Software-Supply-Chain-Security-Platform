import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import authRoutes from './routes/auth';
import uploadRoutes from './routes/uploadRoutes';
import parseRoutes from './routes/parseRoutes';
import scanRoutes from './routes/scanRoutes';
import scanHistoryRoutes from './routes/scanHistoryRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import reportRoutes from './routes/reportRoutes';
import settingsRoutes from './routes/settingsRoutes';
import notificationsRoutes from './routes/notificationsRoutes';

dotenv.config();

const app = express();

// Connect to Database
connectDB();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/parse', parseRoutes);
app.use('/api/scan', scanRoutes);
app.use('/api/scans', scanHistoryRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings',       settingsRoutes);
app.use('/api/notifications',  notificationsRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', message: 'VulnSight API is running' });
});

// Choose port from env or pick a random ephemeral port to avoid conflicts during local dev.
const DEFAULT_PORT = Math.floor(Math.random() * (65000 - 2000)) + 2000;
// For local development prefer a random ephemeral port to avoid collisions.
const PORT = DEFAULT_PORT;

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `\n[server] ERROR: Port ${PORT} is already in use.\n` +
      `[server] Another server process may still be running.\n` +
      `[server] Fix: open Task Manager → kill all "node.exe" processes, then restart.\n`
    );
    // Exit cleanly so the developer sees the message without a huge stack trace
    process.exit(1);
  } else {
    throw err;
  }
});
