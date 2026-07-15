import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Settings as SettingsIcon, Plug, Bell, SlidersHorizontal,
  Eye, EyeOff, Copy, Check, Mail, Bell as BellIcon,
  ShieldAlert, Key, Loader2, AlertCircle, FileText,
  Calendar, Zap, Trash2, Save, CheckCircle2,
} from 'lucide-react';
import { api } from '../hooks/useApi';

// ─── Types ────────────────────────────────────────────────────────────────────

interface CvssThresholds {
  critical: number;
  high:     number;
  medium:   number;
  low:      number;
}

interface UserSettings {
  cvssThreshold:        number;
  scanSchedule:         'daily' | 'weekly' | 'monthly' | 'manual';
  emailNotifications:   boolean;
  browserNotifications: boolean;
  weeklyReports:        boolean;
  criticalAlerts:       boolean;
  autoDeleteUploads:    boolean;
  cvssThresholds:       CvssThresholds;
}

const DEFAULTS: UserSettings = {
  cvssThreshold:        7.0,
  scanSchedule:         'weekly',
  emailNotifications:   true,
  browserNotifications: false,
  weeklyReports:        true,
  criticalAlerts:       true,
  autoDeleteUploads:    false,
  cvssThresholds: { critical: 9.0, high: 7.0, medium: 4.0, low: 1.0 },
};

// ─── Sub-components ───────────────────────────────────────────────────────────

/** Interactive toggle */
const Toggle: React.FC<{
  enabled: boolean;
  onChange: (val: boolean) => void;
  disabled?: boolean;
}> = ({ enabled, onChange, disabled = false }) => (
  <button
    type="button"
    onClick={() => !disabled && onChange(!enabled)}
    disabled={disabled}
    aria-pressed={enabled}
    className={`relative inline-flex h-6 w-11 items-center rounded-full shrink-0
      transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-1
      ${enabled ? 'bg-indigo-600' : 'bg-gray-200'}
      ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm
      transition-transform ${enabled ? 'translate-x-6' : 'translate-x-1'}`} />
  </button>
);

/** Interactive threshold slider row */
const ThresholdRow: React.FC<{
  label: string; desc: string; colorClass: string;
  value: number; onChange: (v: number) => void; disabled?: boolean;
}> = ({ label, desc, colorClass, value, onChange, disabled = false }) => (
  <div className="p-5 rounded-2xl border border-gray-100 bg-gray-50/50 space-y-3">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-bold text-gray-900">{label}</p>
        <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
      </div>
      <span className={`text-sm font-extrabold px-3 py-1 rounded-lg border ${colorClass}`}>
        CVSS ≥ {value.toFixed(1)}
      </span>
    </div>
    <input
      type="range" min="0" max="10" step="0.1"
      value={value}
      disabled={disabled}
      onChange={e => onChange(parseFloat(e.target.value))}
      className="w-full h-2 rounded-full appearance-none cursor-pointer accent-indigo-600
        disabled:cursor-not-allowed disabled:opacity-60"
    />
    <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase tracking-wider">
      <span>0.0 — None</span>
      <span>10.0 — Critical</span>
    </div>
  </div>
);

// ─── Tab config ───────────────────────────────────────────────────────────────

const TABS = [
  { label: 'General',       icon: SettingsIcon      },
  { label: 'Notifications', icon: Bell              },
  { label: 'Thresholds',    icon: SlidersHorizontal },
  { label: 'Integrations',  icon: Plug              },
];

// ─── Main component ───────────────────────────────────────────────────────────

const Settings: React.FC = () => {
  const [activeTab,   setActiveTab]   = useState(0);
  const [settings,    setSettings]    = useState<UserSettings>(DEFAULTS);
  const [loading,     setLoading]     = useState(true);
  const [loadError,   setLoadError]   = useState('');
  const [saving,      setSaving]      = useState(false);
  const [dirty,       setDirty]       = useState(false);
  const [showToken,   setShowToken]   = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Toast
  type ToastKind = 'success' | 'error';
  const [toast, setToast] = useState<{ msg: string; kind: ToastKind; visible: boolean }>(
    { msg: '', kind: 'success', visible: false }
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, kind: ToastKind) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, kind, visible: true });
    toastTimer.current = setTimeout(
      () => setToast(t => ({ ...t, visible: false })),
      3500
    );
  }, []);

  // The JWT in localStorage is used as the CLI token
  const cliToken = localStorage.getItem('token') ?? '';

  // ── Fetch settings from MongoDB on mount ───────────────────────────────────
  useEffect(() => {
    setLoading(true);
    setLoadError('');

    api.get<{ success: boolean; settings: UserSettings }>('/api/settings')
      .then(res => {
        // Merge server values over defaults to handle any missing fields
        setSettings({ ...DEFAULTS, ...res.settings });
      })
      .catch(err => {
        setLoadError(err.message ?? 'Failed to load settings. Please refresh.');
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  // ── Field updaters ────────────────────────────────────────────────────────
  const update = useCallback(<K extends keyof UserSettings>(
    key: K, value: UserSettings[K]
  ) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    setDirty(true);
  }, []);

  const updateThreshold = useCallback((
    level: keyof CvssThresholds, value: number
  ) => {
    setSettings(prev => ({
      ...prev,
      cvssThresholds: { ...prev.cvssThresholds, [level]: value },
    }));
    setDirty(true);
  }, []);

  // ── Save via PATCH /api/settings ──────────────────────────────────────────
  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      const res = await api.patch<{ success: boolean; settings: UserSettings }>(
        '/api/settings',
        {
          cvssThreshold:        settings.cvssThreshold,
          scanSchedule:         settings.scanSchedule,
          emailNotifications:   settings.emailNotifications,
          browserNotifications: settings.browserNotifications,
          weeklyReports:        settings.weeklyReports,
          criticalAlerts:       settings.criticalAlerts,
          autoDeleteUploads:    settings.autoDeleteUploads,
          cvssThresholds:       settings.cvssThresholds,
        }
      );
      // Update local state with what the server confirmed
      setSettings({ ...DEFAULTS, ...res.settings });
      setDirty(false);
      showToast('Settings saved successfully.', 'success');
    } catch (err: any) {
      showToast(err.message ?? 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  }, [settings, showToast]);

  const handleCopyToken = () => {
    navigator.clipboard.writeText(cliToken);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  // ── Loading state ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">
        {/* Header skeleton */}
        <div className="mb-8">
          <div className="h-3 w-24 bg-gray-200 rounded animate-pulse mb-3" />
          <div className="h-8 w-40 bg-gray-200 rounded-xl animate-pulse mb-2" />
          <div className="h-4 w-96 bg-gray-100 rounded animate-pulse" />
        </div>
        <div className="flex items-center justify-center h-48 gap-3 text-gray-400">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
          <span className="text-sm font-semibold text-gray-500">Loading your settings…</span>
        </div>
      </div>
    );
  }

  // ── Error state ────────────────────────────────────────────────────────────
  if (loadError) {
    return (
      <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">
        <div className="mb-8">
          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">Configuration</p>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Settings</h1>
        </div>
        <div className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-start gap-4 max-w-lg">
          <AlertCircle className="h-6 w-6 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-800 mb-1">Failed to load settings</p>
            <p className="text-xs text-red-600 leading-relaxed">{loadError}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-3 text-xs font-bold text-red-700 underline hover:text-red-900 transition-colors"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── Loaded — render full settings UI ──────────────────────────────────────
  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">

      {/* Toast */}
      <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5
        rounded-2xl shadow-xl border transition-all duration-300
        ${toast.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}
        ${toast.kind === 'success'
          ? 'bg-white border-green-200 text-green-800'
          : 'bg-white border-red-200 text-red-800'}`}>
        {toast.kind === 'success'
          ? <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
          : <AlertCircle  className="h-5 w-5 text-red-500 shrink-0"   />}
        <span className="text-sm font-semibold">{toast.msg}</span>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">
            Configuration
          </p>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-1">Settings</h1>
          <p className="text-sm text-gray-500 max-w-2xl">
            Configure security thresholds, notifications and scanner behaviour.
            Changes are persisted to MongoDB.
          </p>
        </div>

        {/* Save button */}
        <button
          onClick={handleSave}
          disabled={!dirty || saving}
          className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold
            transition-all shrink-0
            ${dirty && !saving
              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-200'
              : 'bg-gray-100 text-gray-400 cursor-not-allowed'}`}
        >
          {saving
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
            : <><Save    className="h-4 w-4" /> {dirty ? 'Save Changes' : 'Saved'}</>}
        </button>
      </div>

      {/* Unsaved-changes banner */}
      {dirty && (
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-200
          rounded-2xl px-5 py-3 mb-6">
          <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
          <p className="text-sm font-semibold text-amber-800">
            You have unsaved changes.
            Click <strong>Save Changes</strong> to persist them to MongoDB.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-10 gap-8">

        {/* Left nav */}
        <div className="xl:col-span-3">
          <div className="bg-white rounded-3xl p-3 shadow-sm border border-gray-100 sticky top-8">
            <nav className="space-y-1">
              {TABS.map((tab, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveTab(idx)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold
                    transition-all text-left
                    ${activeTab === idx
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-200'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}
                >
                  <tab.icon className={`h-5 w-5 shrink-0
                    ${activeTab === idx ? 'text-white' : 'text-gray-400'}`} />
                  {tab.label}
                </button>
              ))}
            </nav>
            <div className="mt-4 px-4 pb-2">
              <p className="text-[10px] text-gray-400 font-medium">
                Settings are persisted in MongoDB — not in localStorage.
              </p>
            </div>
          </div>
        </div>

        {/* Right content */}
        <div className="xl:col-span-7 space-y-6">

          {/* ═══ TAB 0: GENERAL ═══ */}
          {activeTab === 0 && (
            <>
              {/* Scanner config */}
              <div className="bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-100">
                    <Zap className="h-5 w-5 text-indigo-600" />
                  </div>
                  <h2 className="text-base font-extrabold text-gray-900">Vulnerability Scanner</h2>
                </div>

                {/* Scan schedule */}
                <div className="mb-6">
                  <div className="flex items-center gap-2 mb-2">
                    <Calendar className="h-4 w-4 text-gray-400" />
                    <label className="text-sm font-bold text-gray-700">Scanning Schedule</label>
                  </div>
                  <select
                    value={settings.scanSchedule}
                    onChange={e => update('scanSchedule', e.target.value as UserSettings['scanSchedule'])}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3
                      text-sm font-medium text-gray-900 focus:ring-2 focus:ring-indigo-300
                      focus:border-indigo-400 outline-none transition-all cursor-pointer
                      appearance-none"
                  >
                    <option value="daily">Daily — automatic full scan</option>
                    <option value="weekly">Weekly — scheduled scan</option>
                    <option value="monthly">Monthly — periodic scan</option>
                    <option value="manual">Manual — scan on demand only</option>
                  </select>
                  <p className="text-xs text-gray-400 mt-1.5">
                    How often VulnSight automatically re-scans your projects.
                  </p>
                </div>

                {/* Alert threshold */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <label className="text-sm font-bold text-gray-700">Alert Threshold</label>
                    <span className="text-sm font-extrabold text-indigo-600 bg-indigo-50
                      border border-indigo-100 px-3 py-1 rounded-lg">
                      CVSS &gt; {settings.cvssThreshold.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range" min="1" max="10" step="0.1"
                    value={settings.cvssThreshold}
                    onChange={e => update('cvssThreshold', parseFloat(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-full appearance-none cursor-pointer accent-indigo-600"
                  />
                  <div className="flex justify-between mt-1.5 text-[10px] font-bold text-gray-400
                    uppercase tracking-wider">
                    <span>Low (1.0)</span>
                    <span>Critical (10.0)</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-2">
                    Vulnerabilities with CVSS above this value trigger alerts.
                  </p>
                </div>
              </div>

              {/* File management */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-5">
                  <div className="p-2.5 bg-red-50 rounded-xl border border-red-100">
                    <Trash2 className="h-5 w-5 text-red-500" />
                  </div>
                  <h2 className="text-base font-extrabold text-gray-900">File Management</h2>
                </div>
                <div className="flex items-start justify-between gap-6 p-4 rounded-2xl
                  border border-gray-100 bg-gray-50/50">
                  <div>
                    <p className="text-sm font-bold text-gray-900">Auto-Delete Uploaded Files</p>
                    <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                      Automatically remove manifest files from the server after scanning completes.
                    </p>
                  </div>
                  <Toggle
                    enabled={settings.autoDeleteUploads}
                    onChange={v => update('autoDeleteUploads', v)}
                  />
                </div>
              </div>

              {/* CLI Token */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-2">
                  <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-100">
                    <Key className="h-5 w-5 text-indigo-600" />
                  </div>
                  <h2 className="text-base font-extrabold text-gray-900">CLI / CI Token</h2>
                </div>
                <p className="text-sm text-gray-500 mb-5">
                  Use your JWT in CI/CD pipelines to authenticate VulnSight API calls.
                </p>
                <div className="flex items-center gap-2 bg-gray-950 rounded-xl p-4 font-mono mb-3">
                  <FileText className="h-4 w-4 text-gray-500 shrink-0" />
                  <code className="text-emerald-400 flex-1 overflow-x-auto select-all text-xs">
                    {showToken
                      ? cliToken
                      : '•'.repeat(Math.min(cliToken.length, 56))}
                  </code>
                  <button
                    onClick={() => setShowToken(s => !s)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                    title={showToken ? 'Hide' : 'Reveal'}
                  >
                    {showToken
                      ? <EyeOff className="h-4 w-4" />
                      : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    onClick={handleCopyToken}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
                    title="Copy"
                  >
                    {copiedToken
                      ? <Check className="h-4 w-4 text-green-400" />
                      : <Copy className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-xs text-amber-600 bg-amber-50 border border-amber-100
                  px-3 py-2 rounded-xl">
                  Keep this token secret. It grants full API access to your account.
                </p>
              </div>
            </>
          )}

          {/* ═══ TAB 1: NOTIFICATIONS ═══ */}
          {activeTab === 1 && (
            <div className="bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-100">
                  <BellIcon className="h-5 w-5 text-blue-600" />
                </div>
                <h2 className="text-base font-extrabold text-gray-900">Notification Preferences</h2>
              </div>

              <div className="space-y-4">
                {[
                  {
                    icon:   <Mail      className="h-5 w-5 text-blue-500"    />,
                    iconBg: 'bg-blue-50 border-blue-100',
                    label:  'Email Alerts',
                    desc:   'Receive vulnerability scan results and alerts via email.',
                    field:  'emailNotifications' as const,
                  },
                  {
                    icon:   <BellIcon  className="h-5 w-5 text-purple-500"  />,
                    iconBg: 'bg-purple-50 border-purple-100',
                    label:  'Browser Notifications',
                    desc:   'Show desktop push notifications when scans complete.',
                    field:  'browserNotifications' as const,
                  },
                  {
                    icon:   <FileText  className="h-5 w-5 text-emerald-500" />,
                    iconBg: 'bg-emerald-50 border-emerald-100',
                    label:  'Weekly Security Reports',
                    desc:   'Receive an auto-generated weekly digest of your security posture.',
                    field:  'weeklyReports' as const,
                  },
                  {
                    icon:   <ShieldAlert className="h-5 w-5 text-red-500"   />,
                    iconBg: 'bg-red-50 border-red-100',
                    label:  'Critical Vulnerability Alerts',
                    desc:   'Instant notifications for CVSS ≥ 9.0 findings.',
                    field:  'criticalAlerts' as const,
                  },
                ].map((row, i) => (
                  <div key={i}
                    className="flex items-start justify-between gap-4 p-4 rounded-2xl
                      border border-gray-100 bg-gray-50/30">
                    <div className="flex items-start gap-4">
                      <div className={`p-2.5 rounded-xl border shrink-0 ${row.iconBg}`}>
                        {row.icon}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900">{row.label}</p>
                        <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{row.desc}</p>
                      </div>
                    </div>
                    <Toggle
                      enabled={settings[row.field]}
                      onChange={v => update(row.field, v)}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ═══ TAB 2: THRESHOLDS ═══ */}
          {activeTab === 2 && (
            <div className="bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-orange-50 rounded-xl border border-orange-100">
                  <SlidersHorizontal className="h-5 w-5 text-orange-600" />
                </div>
                <h2 className="text-base font-extrabold text-gray-900">Scanner Thresholds</h2>
              </div>
              <p className="text-sm text-gray-500 mb-6">
                Per-severity CVSS thresholds loaded from your account settings.
              </p>
              <div className="space-y-4">
                <ThresholdRow
                  label="Critical"
                  desc="Block or fail builds — immediate action required"
                  colorClass="bg-red-50 text-red-700 border-red-200"
                  value={settings.cvssThresholds.critical}
                  onChange={v => updateThreshold('critical', v)}
                  disabled={saving}
                />
                <ThresholdRow
                  label="High"
                  desc="Warn and notify — address within current sprint"
                  colorClass="bg-orange-50 text-orange-700 border-orange-200"
                  value={settings.cvssThresholds.high}
                  onChange={v => updateThreshold('high', v)}
                  disabled={saving}
                />
                <ThresholdRow
                  label="Medium"
                  desc="Log and track — address in next planned cycle"
                  colorClass="bg-yellow-50 text-yellow-700 border-yellow-200"
                  value={settings.cvssThresholds.medium}
                  onChange={v => updateThreshold('medium', v)}
                  disabled={saving}
                />
                <ThresholdRow
                  label="Low"
                  desc="Monitor only — address when convenient"
                  colorClass="bg-green-50 text-green-700 border-green-200"
                  value={settings.cvssThresholds.low}
                  onChange={v => updateThreshold('low', v)}
                  disabled={saving}
                />
              </div>
            </div>
          )}

          {/* ═══ TAB 3: INTEGRATIONS ═══ */}
          {activeTab === 3 && (
            <div className="bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-gray-100">
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-gray-100 rounded-xl border border-gray-200">
                  <Plug className="h-5 w-5 text-gray-600" />
                </div>
                <h2 className="text-base font-extrabold text-gray-900">API & Integrations</h2>
              </div>
              <p className="text-sm text-gray-500 mb-6">
                Third-party integration status. Full OAuth and webhook management coming soon.
              </p>
              <div className="space-y-3">
                {[
                  { name: 'GitHub',     hint: 'Auto-scan on push events',              status: 'Coming soon' },
                  { name: 'GitLab CI',  hint: 'Trigger scans from GitLab pipelines',   status: 'Coming soon' },
                  { name: 'Slack',      hint: 'Post alerts to a Slack channel',        status: 'Coming soon' },
                  { name: 'OSV.dev',    hint: 'Vulnerability database (always active)',status: 'Active'      },
                  { name: 'NVD / NIST', hint: 'CVE enrichment via NIST API',           status: 'Planned'     },
                ].map(item => (
                  <div key={item.name}
                    className="flex items-center justify-between p-4 rounded-2xl border
                      border-gray-100 hover:bg-gray-50/50 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-100">
                        <Plug className="h-5 w-5 text-gray-400" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900">{item.name}</p>
                        <p className="text-xs text-gray-500">{item.hint}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full border
                      ${item.status === 'Active'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : item.status === 'Coming soon'
                        ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                        : 'bg-gray-100 text-gray-500 border-gray-200'}`}>
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default Settings;
