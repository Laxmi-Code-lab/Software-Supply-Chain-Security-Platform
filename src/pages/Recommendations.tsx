import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  ArrowRight, Shield, ShieldAlert, AlertTriangle, AlertCircle,
  Zap, Copy, Check, CheckCircle2, Circle, Sparkles,
  Package, Terminal, Loader2, Info,
  ChevronDown, ChevronUp,
} from 'lucide-react';
import { useScan } from '../context/ScanContext';
import { api } from '../hooks/useApi';

// ─── Types ────────────────────────────────────────────────────────────────────

type Priority = 'Critical' | 'High' | 'Medium' | 'Low';
type Ecosystem = 'npm' | 'PyPI' | 'Maven' | string;

interface Recommendation {
  package: string;
  currentVersion: string;
  recommendedVersion: string | null;
  ecosystem: Ecosystem;
  severity: string | null;
  priority: Priority;
  recommendation: string;
  riskReduction: string;
  vulnerabilityIds: string[];
}

interface RecsApiResponse {
  success: boolean;
  scanId: string;
  count: number;
  recommendations: Recommendation[];
}

// ─── Priority visual config ───────────────────────────────────────────────────

const P_CONFIG: Record<Priority, {
  iconBg: string; iconColor: string;
  badge: string; badgeText: string; badgeBorder: string;
  cardBorder: string; dot: string;
}> = {
  Critical: {
    iconBg: 'bg-red-50',    iconColor: 'text-red-500',
    badge: 'bg-red-50',     badgeText: 'text-red-700',    badgeBorder: 'border-red-200',
    cardBorder: 'hover:border-red-200', dot: 'bg-red-500',
  },
  High: {
    iconBg: 'bg-orange-50', iconColor: 'text-orange-500',
    badge: 'bg-orange-50',  badgeText: 'text-orange-700', badgeBorder: 'border-orange-200',
    cardBorder: 'hover:border-orange-200', dot: 'bg-orange-500',
  },
  Medium: {
    iconBg: 'bg-yellow-50', iconColor: 'text-yellow-500',
    badge: 'bg-yellow-50',  badgeText: 'text-yellow-700', badgeBorder: 'border-yellow-200',
    cardBorder: 'hover:border-yellow-200', dot: 'bg-yellow-500',
  },
  Low: {
    iconBg: 'bg-green-50',  iconColor: 'text-green-500',
    badge: 'bg-green-50',   badgeText: 'text-green-700',  badgeBorder: 'border-green-200',
    cardBorder: 'hover:border-green-200', dot: 'bg-green-500',
  },
};

// ─── Ecosystem icon ───────────────────────────────────────────────────────────

const EcoIcon: React.FC<{ ecosystem: Ecosystem }> = ({ ecosystem }) => {
  const eco = ecosystem?.toLowerCase();
  if (eco === 'npm')   return <span className="text-[10px] font-extrabold text-red-600 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded">npm</span>;
  if (eco === 'pypi')  return <span className="text-[10px] font-extrabold text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">pip</span>;
  if (eco === 'maven') return <span className="text-[10px] font-extrabold text-amber-600 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded">mvn</span>;
  return <span className="text-[10px] font-extrabold text-gray-500 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded">{ecosystem}</span>;
};

// ─── Install command generator ────────────────────────────────────────────────

function buildInstallCommand(rec: Recommendation): string {
  const ver = rec.recommendedVersion;
  const eco = rec.ecosystem?.toLowerCase();

  if (eco === 'npm') {
    return ver
      ? `npm install ${rec.package}@${ver}`
      : `npm install ${rec.package}@latest`;
  }
  if (eco === 'pypi') {
    return ver
      ? `pip install ${rec.package}==${ver}`
      : `pip install --upgrade ${rec.package}`;
  }
  if (eco === 'maven') {
    return ver
      ? `<!-- pom.xml: update <version>${ver}</version> for ${rec.package} -->`
      : `<!-- pom.xml: update <version> for ${rec.package} to latest -->`;
  }
  return ver
    ? `Update ${rec.package} to version ${ver}`
    : `Update ${rec.package} to latest`;
}

// ─── CVSS display helper ──────────────────────────────────────────────────────

function parseCvss(raw: string | null): { display: string; numeric: number | null } {
  if (!raw) return { display: 'N/A', numeric: null };
  const num = parseFloat(raw);
  if (!isNaN(num)) return { display: num.toFixed(1), numeric: num };
  // vector string — try to extract base score keyword
  const upper = raw.toUpperCase();
  if (upper.includes('CRITICAL')) return { display: 'Critical', numeric: 9.5 };
  if (upper.includes('HIGH'))     return { display: 'High',     numeric: 7.5 };
  if (upper.includes('MEDIUM'))   return { display: 'Medium',   numeric: 5.0 };
  if (upper.includes('LOW'))      return { display: 'Low',      numeric: 2.0 };
  return { display: 'N/A', numeric: null };
}

// ─── Single recommendation card ───────────────────────────────────────────────

const RecCard: React.FC<{ rec: Recommendation }> = ({ rec }) => {
  const [copied,    setCopied]    = useState(false);
  const [expanded,  setExpanded]  = useState(false);

  const cfg     = P_CONFIG[rec.priority] ?? P_CONFIG.Low;
  const cmd     = buildInstallCommand(rec);
  const cvss    = parseCvss(rec.severity);
  const isMaven = rec.ecosystem?.toLowerCase() === 'maven';

  // CVE IDs from vulnerabilityIds (filter to CVE-* only, show OSV ID as fallback)
  const cveIds  = rec.vulnerabilityIds.filter(id => id.startsWith('CVE-'));
  const osvIds  = rec.vulnerabilityIds.filter(id => !id.startsWith('CVE-'));
  const displayIds = cveIds.length > 0 ? cveIds : osvIds;

  const handleCopy = () => {
    navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const PriorityIcon =
    rec.priority === 'Critical' ? ShieldAlert :
    rec.priority === 'High'     ? AlertTriangle :
    rec.priority === 'Medium'   ? AlertCircle : Shield;

  return (
    <div className={`bg-white rounded-3xl border border-gray-100 shadow-sm
      hover:shadow-md ${cfg.cardBorder} transition-all duration-200 overflow-hidden`}>

      {/* Priority accent bar */}
      <div className={`h-1 w-full ${cfg.dot}`} />

      <div className="p-6">
        {/* Header row */}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div className="flex items-start gap-4 min-w-0">
            <div className={`p-3 rounded-xl border shrink-0 ${cfg.iconBg} ${cfg.badgeBorder}`}>
              <PriorityIcon className={`h-6 w-6 ${cfg.iconColor}`} />
            </div>
            <div className="min-w-0">
              {/* Package name */}
              <h2 className="text-base font-extrabold text-gray-900 truncate">
                {rec.package}
              </h2>
              {/* Badges row */}
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md border ${cfg.badge} ${cfg.badgeText} ${cfg.badgeBorder}`}>
                  {rec.priority}
                </span>
                <EcoIcon ecosystem={rec.ecosystem} />
                {cvss.display !== 'N/A' && (
                  <span className="text-[10px] font-bold text-gray-500 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded-md">
                    CVSS {cvss.display}
                  </span>
                )}
                <span className="text-[10px] font-semibold text-gray-400">
                  {rec.vulnerabilityIds.length} CVE{rec.vulnerabilityIds.length !== 1 ? 's' : ''}
                </span>
              </div>
            </div>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border hidden sm:block
              ${cfg.badge} ${cfg.badgeText} ${cfg.badgeBorder}`}>
              {rec.recommendation}
            </span>
            <ArrowRight className="h-5 w-5 text-gray-300" />
          </div>
        </div>

        {/* Version row */}
        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 bg-gray-50 rounded-xl p-3 border border-gray-100 text-center">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Installed</p>
            <p className="text-sm font-extrabold text-gray-900 font-mono">v{rec.currentVersion}</p>
          </div>
          <ArrowRight className="h-4 w-4 text-indigo-400 shrink-0" />
          <div className={`flex-1 rounded-xl p-3 border text-center
            ${rec.recommendedVersion ? 'bg-green-50 border-green-100' : 'bg-gray-50 border-gray-100'}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wider mb-1
              ${rec.recommendedVersion ? 'text-green-600' : 'text-gray-400'}`}>
              {rec.recommendedVersion ? 'Fixed Version' : 'No Fix Yet'}
            </p>
            <p className={`text-sm font-extrabold font-mono
              ${rec.recommendedVersion ? 'text-green-900' : 'text-gray-400'}`}>
              {rec.recommendedVersion ? `v${rec.recommendedVersion}` : '—'}
            </p>
          </div>
        </div>

        {/* Risk reduction text */}
        <p className="text-xs text-gray-500 leading-relaxed mb-4">{rec.riskReduction}</p>

        {/* CVE ID chips */}
        {displayIds.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {displayIds.slice(0, 3).map(id => (
              <span key={id}
                className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-full border
                  ${cfg.badge} ${cfg.badgeText} ${cfg.badgeBorder}`}>
                {id}
              </span>
            ))}
            {displayIds.length > 3 && (
              <span className="text-[10px] font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full border border-gray-200">
                +{displayIds.length - 3} more
              </span>
            )}
          </div>
        )}

        {/* Install command box */}
        <div className="flex items-center gap-2 bg-gray-950 rounded-xl p-3">
          <Terminal className="h-3.5 w-3.5 text-gray-500 shrink-0" />
          <code className={`flex-1 text-xs overflow-x-auto whitespace-pre
            ${isMaven ? 'text-amber-400' : 'text-emerald-400'}`}>
            {cmd}
          </code>
          <button onClick={handleCopy}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-white shrink-0"
            title="Copy command">
            {copied
              ? <Check className="h-3.5 w-3.5 text-green-400" />
              : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Expandable: all CVE IDs */}
        {rec.vulnerabilityIds.length > 3 && (
          <button
            onClick={() => setExpanded(e => !e)}
            className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors">
            {expanded
              ? <><ChevronUp className="h-3.5 w-3.5" /> Hide CVE IDs</>
              : <><ChevronDown className="h-3.5 w-3.5" /> Show all {rec.vulnerabilityIds.length} CVE IDs</>}
          </button>
        )}
        {expanded && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {rec.vulnerabilityIds.map(id => (
              <span key={id}
                className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full border bg-gray-50 text-gray-600 border-gray-200">
                {id}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Main page component ──────────────────────────────────────────────────────

const Recommendations: React.FC = () => {
  const { scanId: ctxScanId } = useScan();
  const scanId = ctxScanId ?? localStorage.getItem('lastScanId');

  const [recs,     setRecs]     = useState<Recommendation[]>([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  // Checklist items — labels of completed actions, persisted in Settings
  const [checklist, setChecklist] = useState<{ label: string; done: boolean }[]>([]);
  const [, setSettingsLoading] = useState(true);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Toast for checklist save feedback
  type ToastKind = 'success' | 'error';
  const [toast,      setToast]      = useState<{ msg: string; kind: ToastKind } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, kind: ToastKind) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ msg, kind });
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  }, []);

  // ── Load persisted checklist from settings on mount ───────────────────────
  useEffect(() => {
    api.get<{ success: boolean; settings: { checklistItems?: string[] } }>('/api/settings')
      .then(res => {
        // Store completed labels so we can mark items done when recs load
        const done = new Set<string>(res.settings?.checklistItems ?? []);
        setChecklist(prev => prev.map(item => ({ ...item, done: done.has(item.label) })));
      })
      .catch(() => {})   // non-fatal — checklist defaults to all unchecked
      .finally(() => setSettingsLoading(false));
  }, []);

  // ── Fetch recommendations on scanId change ────────────────────────────────
  useEffect(() => {
    if (!scanId) return;
    setLoading(true);
    setError('');
    api.get<RecsApiResponse>(`/api/scans/${scanId}/recommendations`)
      .then(data => {
        const list = data.recommendations ?? [];
        setRecs(list);
        const topItems = list
          .filter(r => r.priority === 'Critical' || r.priority === 'High')
          .slice(0, 5)
          .map(r => ({
            label: `${r.recommendation}: ${r.package} → v${r.recommendedVersion ?? 'latest'}`,
            done: false,
          }));
        // Merge with persisted done state once settings have loaded
        setChecklist(prev => {
          const doneSet = new Set(prev.filter(p => p.done).map(p => p.label));
          return topItems.map(item => ({ ...item, done: doneSet.has(item.label) }));
        });
      })
      .catch(e => setError(e.message ?? 'Failed to load recommendations.'))
      .finally(() => setLoading(false));
  }, [scanId]);

  // ── Persist checklist to settings (debounced 600 ms) ─────────────────────
  const persistChecklist = useCallback((updated: { label: string; done: boolean }[]) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const completedLabels = updated.filter(i => i.done).map(i => i.label);
      api.patch('/api/settings', { checklistItems: completedLabels })
        .then(() => showToast('Checklist saved.', 'success'))
        .catch(() => showToast('Failed to save checklist. Please try again.', 'error'));
    }, 600);
  }, [showToast]);

  const toggleCheck = useCallback((idx: number) => {
    setChecklist(prev => {
      const updated = prev.map((item, i) =>
        i === idx ? { ...item, done: !item.done } : item
      );
      persistChecklist(updated);
      return updated;
    });
  }, [persistChecklist]);

  // Summary counts
  const counts = {
    critical: recs.filter(r => r.priority === 'Critical').length,
    high:     recs.filter(r => r.priority === 'High').length,
    medium:   recs.filter(r => r.priority === 'Medium').length,
    low:      recs.filter(r => r.priority === 'Low').length,
    autofix:  recs.filter(r => r.recommendedVersion !== null).length,
  };

  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">

      {/* Checklist save toast */}
      <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5
        rounded-2xl shadow-xl border transition-all duration-300 font-sans
        ${toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}
        ${toast?.kind === 'success'
          ? 'bg-white border-green-200 text-green-800'
          : 'bg-white border-red-200 text-red-800'}`}>
        {toast?.kind === 'success'
          ? <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
          : <AlertCircle  className="h-5 w-5 text-red-500 shrink-0" />}
        <span className="text-sm font-semibold">{toast?.msg}</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">
          Fix Recommendations
        </p>
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-2">
          Recommendations
        </h1>
        <p className="text-sm text-gray-500 max-w-2xl">
          Prioritised upgrade guidance for every vulnerable dependency detected in your scan.
          Commands are generated automatically based on ecosystem.
        </p>
      </div>

      {/* No scan state */}
      {!scanId && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3">
          <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-800">No scan selected</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Upload and analyse a dependency file first, then come back here.
            </p>
          </div>
        </div>
      )}

      {/* Loading */}
      {scanId && loading && (
        <div className="flex items-center justify-center h-64 gap-3 text-gray-400">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
          <span className="text-sm font-semibold">Loading recommendations…</span>
        </div>
      )}

      {/* Error */}
      {scanId && !loading && error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-5 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-800">Failed to load recommendations</p>
            <p className="text-xs text-red-600 mt-0.5">{error}</p>
          </div>
        </div>
      )}

      {/* Main content */}
      {scanId && !loading && !error && (
        <div className="grid grid-cols-1 xl:grid-cols-10 gap-8">

          {/* ── LEFT: Recommendation cards ─────────────────────────────── */}
          <div className="xl:col-span-7 space-y-5">

            {/* Empty state */}
            {recs.length === 0 && (
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-14 flex flex-col items-center gap-4 text-center">
                <div className="p-5 bg-green-50 rounded-3xl border border-green-200">
                  <CheckCircle2 className="h-12 w-12 text-green-400" />
                </div>
                <div>
                  <p className="text-lg font-bold text-gray-700">All clear!</p>
                  <p className="text-sm text-gray-400 mt-1">
                    No vulnerable packages found in this scan. Your dependencies are clean.
                  </p>
                </div>
              </div>
            )}

            {/* Cards */}
            {recs.map((rec, i) => (
              <RecCard key={`${rec.package}-${i}`} rec={rec} />
            ))}
          </div>

          {/* ── RIGHT: Summary + Smart panel + Checklist ───────────────── */}
          <div className="xl:col-span-3 space-y-6">

            {/* Summary card */}
            {recs.length > 0 && (
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-5">
                  <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-100">
                    <Sparkles className="h-5 w-5 text-indigo-600" />
                  </div>
                  <h2 className="text-base font-extrabold text-gray-900">Summary</h2>
                </div>

                <div className="space-y-2">
                  {[
                    { label: 'Total Packages',  value: recs.length,       color: 'text-gray-900', bg: 'bg-gray-50 border-gray-100'       },
                    { label: 'Critical',         value: counts.critical,   color: 'text-red-700',  bg: 'bg-red-50 border-red-100'         },
                    { label: 'High',             value: counts.high,       color: 'text-orange-700',bg:'bg-orange-50 border-orange-100'  },
                    { label: 'Medium',           value: counts.medium,     color: 'text-yellow-700',bg:'bg-yellow-50 border-yellow-100'  },
                    { label: 'Low',              value: counts.low,        color: 'text-green-700', bg: 'bg-green-50 border-green-100'   },
                    { label: 'Auto-fixable',     value: counts.autofix,    color: 'text-indigo-700',bg:'bg-indigo-50 border-indigo-100'  },
                  ].map(({ label, value, color, bg }) => (
                    <div key={label} className={`flex items-center justify-between px-4 py-2.5 rounded-xl border ${bg}`}>
                      <span className="text-sm font-semibold text-gray-600">{label}</span>
                      <span className={`text-sm font-extrabold ${color}`}>{value}</span>
                    </div>
                  ))}
                </div>

                {counts.autofix > 0 && (
                  <div className="mt-4 bg-indigo-50 rounded-xl p-3 border border-indigo-100 flex items-center gap-2">
                    <Zap className="h-4 w-4 text-indigo-500 shrink-0" />
                    <p className="text-xs font-semibold text-indigo-700">
                      {counts.autofix} package{counts.autofix > 1 ? 's have' : ' has'} a known fix available
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Smart remediation info */}
            <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-100/40 blur-3xl rounded-full pointer-events-none" />
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 bg-indigo-50 rounded-xl border border-indigo-100">
                  <Sparkles className="h-5 w-5 text-indigo-600" />
                </div>
                <h2 className="text-base font-extrabold text-gray-900">How to Apply Fixes</h2>
              </div>
              <div className="space-y-3 text-sm text-gray-500">
                <div className="flex items-start gap-2.5">
                  <span className="text-[10px] font-extrabold text-red-600 bg-red-50 border border-red-100 px-1.5 py-0.5 rounded mt-0.5 shrink-0">npm</span>
                  <code className="text-xs text-gray-600 font-mono">npm install package@version</code>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-[10px] font-extrabold text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded mt-0.5 shrink-0">pip</span>
                  <code className="text-xs text-gray-600 font-mono">pip install package==version</code>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="text-[10px] font-extrabold text-amber-600 bg-amber-50 border border-amber-100 px-1.5 py-0.5 rounded mt-0.5 shrink-0">mvn</span>
                  <code className="text-xs text-gray-600 font-mono">Update &lt;version&gt; in pom.xml</code>
                </div>
              </div>
              <p className="text-xs text-gray-400 mt-4 leading-relaxed">
                Copy any command from a card above. After upgrading, re-scan to confirm the vulnerability is resolved.
              </p>
            </div>

            {/* Action checklist — generated from critical/high recs */}
            {checklist.length > 0 && (
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
                <div className="flex items-center gap-3 mb-5">
                  <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-100">
                    <Package className="h-5 w-5 text-emerald-600" />
                  </div>
                  <h2 className="text-base font-extrabold text-gray-900">Action Checklist</h2>
                </div>
                <div className="space-y-2">
                  {checklist.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => toggleCheck(idx)}
                      className={`w-full flex items-start gap-3 text-left p-3 rounded-xl border transition-all
                        ${item.done
                          ? 'bg-emerald-50/50 border-emerald-200'
                          : 'bg-gray-50 border-gray-100 hover:border-indigo-200 hover:bg-indigo-50/20'}`}
                    >
                      {item.done
                        ? <CheckCircle2 className="h-4 w-4 text-emerald-500 mt-0.5 shrink-0" />
                        : <Circle        className="h-4 w-4 text-gray-300 mt-0.5 shrink-0" />}
                      <span className={`text-xs font-semibold leading-relaxed
                        ${item.done ? 'text-emerald-700 line-through' : 'text-gray-700'}`}>
                        {item.label}
                      </span>
                    </button>
                  ))}
                </div>
                {checklist.every(c => c.done) && checklist.length > 0 && (
                  <div className="mt-4 flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <p className="text-xs font-bold text-emerald-700">All critical items addressed! Run a new scan to verify.</p>
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
};

export default Recommendations;
