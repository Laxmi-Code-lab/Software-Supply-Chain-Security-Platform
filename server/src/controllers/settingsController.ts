import { Request, Response } from 'express';
import { Settings } from '../models/Settings';

// ─── Allowed fields for PATCH (whitelist to prevent mass-assignment) ──────────
const PATCHABLE_FIELDS = new Set([
  'cvssThreshold',
  'scanSchedule',
  'emailNotifications',
  'browserNotifications',
  'weeklyReports',
  'criticalAlerts',
  'autoDeleteUploads',
  'cvssThresholds',
  'checklistItems',
]);

// ─── GET /api/settings ────────────────────────────────────────────────────────

/**
 * @desc    Get settings for the logged-in user.
 *          Creates a default document if one doesn't exist yet (first visit).
 * @route   GET /api/settings
 * @access  Private
 */
export const getSettings = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;

  try {
    // findOneAndUpdate with upsert = create defaults on first access
    const settings = await Settings.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({ success: true, settings });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to retrieve settings: ${err.message}`,
    });
  }
};

// ─── PATCH /api/settings ──────────────────────────────────────────────────────

/**
 * @desc    Update settings for the logged-in user (partial update).
 * @route   PATCH /api/settings
 * @access  Private
 *
 * Body (all fields optional):
 * {
 *   cvssThreshold:        number,          // 0–10
 *   scanSchedule:         string,          // 'daily'|'weekly'|'monthly'|'manual'
 *   emailNotifications:   boolean,
 *   browserNotifications: boolean,
 *   weeklyReports:        boolean,
 *   autoDeleteUploads:    boolean,
 *   cvssThresholds: {
 *     critical: number,
 *     high:     number,
 *     medium:   number,
 *     low:      number,
 *   }
 * }
 */
export const updateSettings = async (req: Request, res: Response): Promise<any> => {
  const userId = (req as any).user?._id;

  // Build update object from whitelisted fields only
  const update: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(req.body)) {
    if (!PATCHABLE_FIELDS.has(key)) continue;

    // Type validation per field
    if (key === 'cvssThreshold') {
      const num = Number(value);
      if (isNaN(num) || num < 0 || num > 10) {
        return res.status(400).json({
          success: false,
          message: 'cvssThreshold must be a number between 0 and 10.',
        });
      }
      update[key] = Math.round(num * 10) / 10;
      continue;
    }

    if (key === 'scanSchedule') {
      const allowed = ['daily', 'weekly', 'monthly', 'manual'];
      if (!allowed.includes(value as string)) {
        return res.status(400).json({
          success: false,
          message: `scanSchedule must be one of: ${allowed.join(', ')}.`,
        });
      }
      update[key] = value;
      continue;
    }

    if (['emailNotifications', 'browserNotifications', 'weeklyReports', 'criticalAlerts', 'autoDeleteUploads'].includes(key)) {
      update[key] = Boolean(value);
      continue;
    }

    if (key === 'checklistItems') {
      if (!Array.isArray(value)) {
        return res.status(400).json({
          success: false,
          message: 'checklistItems must be an array of strings.',
        });
      }
      update[key] = (value as unknown[]).map(String);
      continue;
    }

    if (key === 'cvssThresholds' && typeof value === 'object' && value !== null) {
      const t = value as Record<string, unknown>;
      const thresholds: Record<string, number> = {};
      for (const level of ['critical', 'high', 'medium', 'low']) {
        if (level in t) {
          const num = Number(t[level]);
          if (isNaN(num) || num < 0 || num > 10) {
            return res.status(400).json({
              success: false,
              message: `cvssThresholds.${level} must be a number between 0 and 10.`,
            });
          }
          thresholds[level] = Math.round(num * 10) / 10;
        }
      }
      // Merge individual threshold fields (avoid overwriting unchanged levels)
      for (const [level, val] of Object.entries(thresholds)) {
        update[`cvssThresholds.${level}`] = val;
      }
      continue;
    }
  }

  if (Object.keys(update).length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No valid fields provided for update.',
    });
  }

  try {
    const settings = await Settings.findOneAndUpdate(
      { userId },
      { $set: update },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.status(200).json({ success: true, settings });
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      message: `Failed to update settings: ${err.message}`,
    });
  }
};
