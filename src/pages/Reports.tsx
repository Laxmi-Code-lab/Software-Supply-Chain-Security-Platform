import React, { useEffect, useState, useCallback } from 'react';
import {
  FileText, Download, Calendar, FileSpreadsheet, FileJson,
  Plus, CheckCircle2, ListChecks, Activity, Package,
  ShieldAlert, AlertTriangle, Settings2, TrendingUp,
  Loader2, AlertCircle, Info, Shield, Eye,
} from 'lucide-react';
import { useScan } from '../context/ScanContext';
import { api, getToken } from '../hooks/useApi';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ScanData {
  _id: string;
  projectName: string;
  fileName: string;
  fileType: string;
  scanDate: string;
  scanStatus: string;
  totalDependencies: number;
  vulnerablePackages: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  riskScore: number;
  securityStatus: string;
  results: Array<{ package: string; version: string; ecosystem: string; vulnerabilities: any[] }>;
}

interface ReportHistoryItem {
  _id: string;
  projectName: string;
  scanId: string;
  generatedAt: string;
  createdAt: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const REPORT_SECTIONS = [
  { title: 'Executive Summary',     icon: Activity     },
  { title: 'Dependency Inventory',  icon: Package      },
  { title: 'CycloneDX SBOM',        icon: FileJson     },
  { title: 'Vulnerability Findings',icon: ShieldAlert  },
  { title: 'CVE Tracking',          icon: AlertTriangle},
  { title: 'Risk Analysis',         icon: TrendingUp   },
  { title: 'Fix Recommendations',   icon: Settings2    },
];

const TIMELINE_STEPS = [
  'Dependency Analysis',
  'Vulnerability Scan',
  'Risk Calculation',
  'SBOM Generation',
  'Report Generation',
];

// ─── triggerDownload helper ───────────────────────────────────────────────────

function triggerDownload(url: string, filename: string): Promise<void> {
  return fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } })
    .then(res => {
      if (!res.ok) throw new Error(`Download failed: ${res.status}`);
      return res.blob();
    })
    .then(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
    });
}

// RiskRing removed (unused)

// ─── Metric tile ─────────────────────────────────────────────────────────────

const MetricTile: React.FC<{
  label: string; value: string | number;
  bg?: string; textColor?: string; borderColor?: string;
}> = ({ label, value, bg = 'bg-gray-50', textColor = 'text-gray-900', borderColor = 'border-gray-100' }) => (
  <div className={`${bg} rounded-2xl p-4 border ${borderColor}`}>
    <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1">{label}</p>
    <p className={`text-2xl font-extrabold ${textColor}`}>{value}</p>
  </div>
);

// ─── Export card ─────────────────────────────────────────────────────────────

interface ExportCardProps {
  title: string; desc: string; icon: React.FC<any>;
  iconColor: string; iconBg: string; cardHover: string;
  disabled: boolean; downloading: boolean;
  onExport: () => void;
}

const ExportCard: React.FC<ExportCardProps> = ({
  title, desc, icon: Icon, iconColor, iconBg, cardHover,
  disabled, downloading, onExport,
}) => (
  <div className={`bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col text-center
    transition-all ${cardHover} hover:shadow-md group`}>
    <div className={`p-4 rounded-2xl mb-4 mx-auto w-16 h-16 flex items-center justify-center ${iconBg}`}>
      <Icon className={`h-8 w-8 ${iconColor}`} />
    </div>
    <h3 className="text-base font-bold text-gray-900 mb-2">{title}</h3>
    <p className="text-sm text-gray-500 mb-4 flex-1 leading-relaxed">{desc}</p>
    <div className="pt-4 border-t border-gray-50 mt-auto">
      <button
        onClick={onExport}
        disabled={disabled || downloading}
        className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold
          transition-all border
          ${disabled || downloading
            ? 'bg-gray-50 text-gray-300 border-gray-100 cursor-not-allowed'
            : 'bg-white text-indigo-600 border-indigo-200 hover:bg-indigo-600 hover:text-white hover:border-indigo-600 shadow-sm'
          }`}
      >
        {downloading
          ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating…</>
          : <><Download className="h-4 w-4" /> Download</>}
      </button>
    </div>
  </div>
);

// ─── Main component ───────────────────────────────────────────────────────────

const Reports: React.FC = () => {
  const { scanId: ctxScanId } = useScan();
  const scanId = ctxScanId ?? localStorage.getItem('lastScanId');

  // Scan data
  const [scan,        setScan]        = useState<ScanData | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError,   setScanError]   = useState('');

  // Report history
  const [history,     setHistory]     = useState<ReportHistoryItem[]>([]);
  const [histLoading, setHistLoading] = useState(false);

  // Export in-progress per format
  const [dlState, setDlState] = useState<Record<string, boolean>>({});

  // Report generation
  const [generating,  setGenerating]  = useState(false);
  const [genError,    setGenError]    = useState('');
  const [genSuccess,  setGenSuccess]  = useState(false);

  // ── Load scan data ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!scanId) return;
    setScanLoading(true);
    setScanError('');
    api.get<{ success: boolean; scan: ScanData }>(`/api/scans/${scanId}`)
      .then(d => setScan(d.scan))
      .catch(e => setScanError(e.message ?? 'Failed to load scan data.'))
      .finally(() => setScanLoading(false));
  }, [scanId]);

  // ── Load report history ─────────────────────────────────────────────────────
  const loadHistory = useCallback(() => {
    setHistLoading(true);
    api.get<{ success: boolean; reports: ReportHistoryItem[] }>('/api/reports?limit=20')
      .then(d => setHistory(d.reports ?? []))
      .catch(() => {})
      .finally(() => setHistLoading(false));
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // ── Generate report ─────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (!scanId) return;
    setGenerating(true);
    setGenError('');
    setGenSuccess(false);
    try {
      await api.get(`/api/scans/${scanId}/report`);
      setGenSuccess(true);
      loadHistory();
      setTimeout(() => setGenSuccess(false), 4000);
    } catch (e: any) {
      setGenError(e.message ?? 'Failed to generate report.');
    } finally {
      setGenerating(false);
    }
  };

  // ── Download helpers ────────────────────────────────────────────────────────
  const handleExport = useCallback(async (
    format: 'pdf' | 'excel' | 'cyclonedx',
    sid: string,
    projectName: string,
  ) => {
    const ext   = format === 'pdf' ? 'pdf' : format === 'excel' ? 'xlsx' : 'cdx.json';
    const label = format === 'pdf' ? 'pdf' : format === 'excel' ? 'excel' : 'sbom';
    const key   = `${sid}-${format}`;
    setDlState(s => ({ ...s, [key]: true }));
    try {
      await triggerDownload(
        `/api/scans/${sid}/export/${format}`,
        `vulnsight-${label}-${projectName.replace(/\s+/g, '-')}.${ext}`,
      );
    } catch (e: any) {
      alert(`Download failed: ${e.message}`);
    } finally {
      setDlState(s => ({ ...s, [key]: false }));
    }
  }, []);

  // ── Derived values ──────────────────────────────────────────────────────────
  const totalVulns = scan
    ? scan.criticalCount + scan.highCount + scan.mediumCount + scan.lowCount
    : 0;

  // Compliance score: penalise per critical (−5) and high (−2), base 100
  const complianceScore = scan
    ? Math.max(0, 100 - scan.criticalCount * 5 - scan.highCount * 2)
    : 0;

  const ringOffset = scan
    ? 213.6 - (213.6 * (scan.riskScore / 100))
    : 213.6;

  const ringColor = scan
    ? scan.riskScore >= 75 ? '#10b981' : scan.riskScore >= 50 ? '#f59e0b' : '#ef4444'
    : '#6366f1';

  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">Export Center</p>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-1">Security Reports</h1>
          <p className="text-sm text-gray-500 max-w-2xl">
            Generate and export professional supply chain security reports from real scan data.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {genSuccess && (
            <span className="flex items-center gap-2 text-sm font-semibold text-green-700 bg-green-50 border border-green-200 px-3 py-2 rounded-xl">
              <CheckCircle2 className="h-4 w-4" /> Report generated
            </span>
          )}
          <button
            onClick={handleGenerate}
            disabled={!scanId || generating}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed
              text-white text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm shadow-indigo-200 transition-all"
          >
            {generating
              ? <><Loader2 className="h-4 w-4 animate-spin" /> Generating…</>
              : <><Plus className="h-4 w-4" /> Generate Report</>}
          </button>
        </div>
      </div>

      {/* No scan banner */}
      {!scanId && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3 mb-6">
          <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-800">No scan selected</p>
            <p className="text-xs text-amber-700 mt-0.5">Upload and analyse a dependency file first, then return here to generate reports.</p>
          </div>
        </div>
      )}

      {/* Scan load error */}
      {scanError && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-600">{scanError}</p>
        </div>
      )}

      {/* Generate error */}
      {genError && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-600">{genError}</p>
        </div>
      )}

      {/* Scan loading */}
      {scanId && scanLoading && (
        <div className="flex items-center justify-center h-48 gap-3 text-gray-400 mb-8">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
          <span className="text-sm font-semibold">Loading scan data…</span>
        </div>
      )}

      {/* ── Row 1: Executive summary + Timeline ────────────────────────────── */}
      {scan && !scanLoading && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 mb-8">

          {/* Executive summary */}
          <div className="xl:col-span-2 bg-white rounded-3xl p-6 lg:p-8 shadow-sm border border-gray-100 flex flex-col lg:flex-row gap-8">

            {/* Left: project info + ring */}
            <div className="lg:w-1/3 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-gray-100 pb-6 lg:pb-0 lg:pr-8">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Project</p>
              <h2 className="text-xl font-extrabold text-gray-900 leading-tight mb-1 break-words">{scan.projectName}</h2>
              <div className="flex items-center gap-2 text-xs text-gray-400 mb-5">
                <Calendar className="h-3.5 w-3.5" />
                {new Date(scan.scanDate).toLocaleString()}
              </div>

              <div className="flex items-center gap-4">
                {/* Ring */}
                <div className="relative flex items-center justify-center" style={{ width: 80, height: 80 }}>
                  <svg width="80" height="80" className="rotate-[-90deg]">
                    <circle cx="40" cy="40" r="34" fill="none" stroke="#f1f5f9" strokeWidth="8" />
                    <circle cx="40" cy="40" r="34" fill="none" stroke={ringColor} strokeWidth="8"
                      strokeDasharray="213.6" strokeDashoffset={ringOffset} strokeLinecap="round" />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-black text-gray-900">{scan.riskScore}</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Risk Score</p>
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full border
                    ${scan.riskScore >= 75 ? 'bg-green-50 text-green-700 border-green-200'
                      : scan.riskScore >= 50 ? 'bg-yellow-50 text-yellow-700 border-yellow-200'
                      : 'bg-red-50 text-red-700 border-red-200'}`}>
                    {scan.securityStatus}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: metric tiles — all from real scan */}
            <div className="lg:w-2/3 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <MetricTile label="Total Dependencies" value={scan.totalDependencies} />
              <MetricTile label="Vulnerable Packages" value={scan.vulnerablePackages}
                bg="bg-orange-50" textColor="text-orange-900" borderColor="border-orange-100" />
              <MetricTile label="Critical CVEs" value={scan.criticalCount}
                bg="bg-red-50" textColor="text-red-900" borderColor="border-red-100" />
              <MetricTile label="High CVEs" value={scan.highCount}
                bg="bg-orange-50" textColor="text-orange-900" borderColor="border-orange-100" />
              <MetricTile label="Medium CVEs" value={scan.mediumCount}
                bg="bg-yellow-50" textColor="text-yellow-900" borderColor="border-yellow-100" />
              <MetricTile label="Low CVEs" value={scan.lowCount}
                bg="bg-green-50" textColor="text-green-900" borderColor="border-green-100" />
              <MetricTile label="Total Vulnerabilities" value={totalVulns}
                bg="bg-indigo-50" textColor="text-indigo-900" borderColor="border-indigo-100" />
              <MetricTile label="Ecosystem" value={scan.fileType} />
              <div className="bg-indigo-50 rounded-2xl p-4 border border-indigo-100">
                <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 mb-1">Compliance</p>
                <div className="flex items-center gap-2">
                  <p className="text-xl font-extrabold text-indigo-900">{complianceScore}%</p>
                  <div className="flex-1 h-1.5 bg-indigo-200 rounded-full overflow-hidden">
                    <div className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${complianceScore}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Generation timeline */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col">
            <div className="flex items-center gap-2 mb-6">
              <ListChecks className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-extrabold text-gray-900">Scan Pipeline</h2>
            </div>
            <div className="flex-1 flex flex-col justify-between relative pl-3 space-y-4">
              <div className="absolute left-4 top-2 bottom-2 w-px bg-indigo-100" />
              {TIMELINE_STEPS.map((step, i) => (
                <div key={i} className="flex items-start gap-4 relative">
                  <div className="w-2.5 h-2.5 rounded-full bg-indigo-600 ring-4 ring-indigo-50 mt-1 z-10 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-gray-900">{step}</p>
                    <p className="text-xs font-semibold text-green-600 mt-0.5 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Completed
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Scan meta */}
            <div className="mt-6 pt-5 border-t border-gray-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400 font-medium">File</span>
                <span className="text-xs font-bold text-gray-700 truncate max-w-[160px]">{scan.fileName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400 font-medium">Status</span>
                <span className="text-xs font-bold text-green-600">{scan.scanStatus}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-400 font-medium">Scan ID</span>
                <span className="text-xs font-mono text-gray-500">{scan._id.slice(-8)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Row 2: Export options ───────────────────────────────────────────── */}
      <div className="mb-8">
        <h2 className="text-lg font-extrabold text-gray-900 mb-4">Export Options</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <ExportCard
            title="PDF Report"
            desc="Branded executive PDF with risk score, CVE table, severity breakdown, and fix recommendations."
            icon={FileText} iconColor="text-red-500" iconBg="bg-red-50" cardHover="hover:border-red-200"
            disabled={!scanId} downloading={!!dlState[`${scanId}-pdf`]}
            onExport={() => scanId && handleExport('pdf', scanId, scan?.projectName ?? 'report')}
          />
          <ExportCard
            title="Excel Workbook"
            desc="3-sheet workbook: Summary, full Vulnerability table, and Recommendations with install commands."
            icon={FileSpreadsheet} iconColor="text-emerald-500" iconBg="bg-emerald-50" cardHover="hover:border-emerald-200"
            disabled={!scanId} downloading={!!dlState[`${scanId}-excel`]}
            onExport={() => scanId && handleExport('excel', scanId, scan?.projectName ?? 'report')}
          />
          <ExportCard
            title="CycloneDX SBOM"
            desc="CycloneDX 1.5 JSON SBOM with components, vulnerabilities, and dependency metadata."
            icon={FileJson} iconColor="text-blue-500" iconBg="bg-blue-50" cardHover="hover:border-blue-200"
            disabled={!scanId} downloading={!!dlState[`${scanId}-cyclonedx`]}
            onExport={() => scanId && handleExport('cyclonedx', scanId, scan?.projectName ?? 'sbom')}
          />
        </div>
        {!scanId && (
          <p className="text-xs text-gray-400 mt-3 text-center">
            Select a scan by uploading a file first — download buttons will unlock automatically.
          </p>
        )}
      </div>

      {/* ── Row 3: Content breakdown + Metrics ─────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8 mb-8">

        {/* Report sections */}
        <div className="xl:col-span-2 bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900 mb-5">Report Content Breakdown</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {REPORT_SECTIONS.map((sec, i) => (
              <div key={i} className="flex items-center justify-between p-4 rounded-2xl border border-gray-100
                hover:border-indigo-100 hover:bg-indigo-50/20 transition-colors group cursor-pointer">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-gray-50 group-hover:bg-indigo-100 rounded-lg transition-colors">
                    <sec.icon className="h-4 w-4 text-gray-500 group-hover:text-indigo-600 transition-colors" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-gray-900">{sec.title}</p>
                    <span className="text-[10px] font-bold text-green-600 flex items-center gap-1 mt-0.5 uppercase tracking-wider">
                      <CheckCircle2 className="h-3 w-3" /> Included
                    </span>
                  </div>
                </div>
                <Eye className="h-4 w-4 text-gray-200 group-hover:text-indigo-400 transition-colors" />
              </div>
            ))}
          </div>
        </div>

        {/* Security metrics — real data */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900 mb-5">Security Metrics</h2>

          {scanLoading && (
            <div className="flex items-center justify-center h-32 text-gray-400 gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-sm">Loading…</span>
            </div>
          )}

          {!scanLoading && !scan && (
            <div className="flex flex-col items-center justify-center h-32 text-gray-300 gap-2">
              <Shield className="h-8 w-8" />
              <p className="text-xs text-gray-400">No scan data yet</p>
            </div>
          )}

          {!scanLoading && scan && (
            <div className="space-y-2">
              {[
                { label: 'Dependencies Analysed', value: scan.totalDependencies, bg: 'bg-gray-50 border-gray-100',         text: 'text-gray-900'   },
                { label: 'Vulnerable Packages',   value: scan.vulnerablePackages, bg: 'bg-orange-50 border-orange-100',     text: 'text-orange-900' },
                { label: 'Total Vulnerabilities', value: totalVulns,             bg: 'bg-rose-50 border-rose-100',          text: 'text-rose-900'   },
                { label: 'Critical CVEs',          value: scan.criticalCount,     bg: 'bg-red-50 border-red-100',            text: 'text-red-900'    },
                { label: 'High CVEs',              value: scan.highCount,         bg: 'bg-orange-50 border-orange-100',      text: 'text-orange-900' },
                { label: 'Medium CVEs',            value: scan.mediumCount,       bg: 'bg-yellow-50 border-yellow-100',      text: 'text-yellow-900' },
                { label: 'Low CVEs',               value: scan.lowCount,          bg: 'bg-green-50 border-green-100',        text: 'text-green-900'  },
                { label: 'Risk Score',             value: `${scan.riskScore}/100`, bg: 'bg-indigo-50 border-indigo-100',     text: 'text-indigo-900' },
                { label: 'Compliance Score',       value: `${complianceScore}%`,  bg: 'bg-emerald-50 border-emerald-100',   text: 'text-emerald-900'},
              ].map(({ label, value, bg, text }) => (
                <div key={label} className={`flex justify-between items-center px-4 py-2.5 rounded-xl border ${bg}`}>
                  <span className="text-xs font-semibold text-gray-600">{label}</span>
                  <span className={`text-sm font-extrabold ${text}`}>{value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Row 4: Report history ───────────────────────────────────────────── */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900">Report History</h2>
          <button onClick={loadHistory} disabled={histLoading}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 transition-colors flex items-center gap-1.5 disabled:opacity-50">
            {histLoading
              ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
              : <Activity className="h-3.5 w-3.5" />}
            Refresh
          </button>
        </div>

        {/* Loading history */}
        {histLoading && history.length === 0 && (
          <div className="flex items-center justify-center py-12 gap-3 text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            <span className="text-sm">Loading report history…</span>
          </div>
        )}

        {/* Empty history */}
        {!histLoading && history.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400">
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
              <FileText className="h-8 w-8 text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-500">No reports generated yet</p>
            <p className="text-xs text-gray-400">
              Click <span className="font-bold text-indigo-600">Generate Report</span> above to create your first report.
            </p>
          </div>
        )}

        {/* History table */}
        {history.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {['Project', 'Generated', 'Scan ID', 'Downloads'].map(h => (
                    <th key={h} className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {history.map(r => (
                  <tr key={r._id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="text-sm font-bold text-gray-900">{r.projectName}</p>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-sm text-gray-500">
                        <Calendar className="h-3.5 w-3.5 text-gray-400" />
                        {new Date(r.generatedAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs font-mono text-gray-400 bg-gray-50 border border-gray-200 px-2 py-1 rounded-lg">
                        {String(r.scanId).slice(-8)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {/* PDF */}
                        <button
                          onClick={() => handleExport('pdf', r.scanId, r.projectName)}
                          disabled={!!dlState[`${r.scanId}-pdf`]}
                          className="flex items-center gap-1 text-xs font-bold text-red-600 bg-red-50
                            border border-red-100 px-2.5 py-1.5 rounded-lg hover:bg-red-100
                            disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {dlState[`${r.scanId}-pdf`]
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <><Download className="h-3 w-3" /> PDF</>}
                        </button>
                        {/* Excel */}
                        <button
                          onClick={() => handleExport('excel', r.scanId, r.projectName)}
                          disabled={!!dlState[`${r.scanId}-excel`]}
                          className="flex items-center gap-1 text-xs font-bold text-emerald-600 bg-emerald-50
                            border border-emerald-100 px-2.5 py-1.5 rounded-lg hover:bg-emerald-100
                            disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {dlState[`${r.scanId}-excel`]
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <><Download className="h-3 w-3" /> Excel</>}
                        </button>
                        {/* SBOM */}
                        <button
                          onClick={() => handleExport('cyclonedx', r.scanId, r.projectName)}
                          disabled={!!dlState[`${r.scanId}-cyclonedx`]}
                          className="flex items-center gap-1 text-xs font-bold text-blue-600 bg-blue-50
                            border border-blue-100 px-2.5 py-1.5 rounded-lg hover:bg-blue-100
                            disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                          {dlState[`${r.scanId}-cyclonedx`]
                            ? <Loader2 className="h-3 w-3 animate-spin" />
                            : <><Download className="h-3 w-3" /> SBOM</>}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;
