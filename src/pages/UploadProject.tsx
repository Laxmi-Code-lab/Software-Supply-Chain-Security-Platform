import React, { useState, useRef, useEffect } from 'react';
import type { DragEvent, ChangeEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useScan } from '../context/ScanContext';
import {
  UploadCloud, FolderOpen, Shield, Search, AlertTriangle,
  CheckCircle2, Clock, Package, Zap, BarChart3, FileSearch,
  ChevronRight, X, Loader2, Link2, FileCode2, RefreshCw,
  AlertCircle, GitBranch, Globe, Info,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
interface ScanOption { id: string; icon: React.FC<{ className?: string }>; title: string; description: string; iconBg: string; iconColor: string; }
interface RecentScan  { _id: string; projectName: string; fileName: string; fileType: string; scanDate: string; riskScore: number; securityStatus: string; vulnerablePackages: number; criticalCount: number; highCount: number; scanStatus: string; createdAt: string; }
interface UploadedFile { name: string; size: number; raw: File; }

// ─── Constants ────────────────────────────────────────────────────────────────
const SCAN_OPTIONS: ScanOption[] = [
  { id: 'sbom',  icon: FileCode2, title: 'Generate SBOM',       description: 'Create a CycloneDX-compliant Software Bill of Materials.',           iconBg: 'bg-indigo-50', iconColor: 'text-indigo-600' },
  { id: 'vuln',  icon: Shield,    title: 'Vulnerability Scan',   description: 'Cross-reference against OSV and NVD databases for known CVEs.',       iconBg: 'bg-red-50',    iconColor: 'text-red-500'   },
  { id: 'dep',   icon: Package,   title: 'Dependency Analysis',  description: 'Map dependency trees and identify version drift.',                    iconBg: 'bg-blue-50',   iconColor: 'text-blue-600'  },
  { id: 'risk',  icon: BarChart3, title: 'Risk Assessment',      description: 'Compute CVSS-weighted risk scores and prioritize remediation.',       iconBg: 'bg-amber-50',  iconColor: 'text-amber-600' },
];
const MANIFEST_TYPES = [
  { name: 'package.json',     ecosystem: 'Node.js / npm'  },
  { name: 'requirements.txt', ecosystem: 'Python / pip'   },
  { name: 'pom.xml',          ecosystem: 'Java / Maven'   },
];

// ─── API helpers ──────────────────────────────────────────────────────────────
function getToken(): string { return localStorage.getItem('token') ?? ''; }

async function apiUpload(file: File): Promise<{ fileName: string }> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/upload', { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: form });
  const text = await res.text();
  if (!text) throw new Error('No response from server. Is the backend running?');
  const data = JSON.parse(text);
  if (!res.ok) throw new Error(data.message ?? 'Upload failed.');
  return data;
}

async function apiScan(fileName: string): Promise<any> {
  const res = await fetch(`/api/scan/${encodeURIComponent(fileName)}`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` } });
  const text = await res.text();
  if (!text) throw new Error('No response from server. Is the backend running?');
  const data = JSON.parse(text);
  if (!res.ok) throw new Error(data.message ?? 'Scan failed.');
  return data;
}

async function apiRecentScans(): Promise<RecentScan[]> {
  const res = await fetch('/api/scans', { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) return [];
  const data = await res.json();
  return data.scans ?? [];
}

// ─── Status badge ─────────────────────────────────────────────────────────────
const statusConfig: Record<string, { label: string; cls: string; spin: boolean }> = {
  COMPLETED: { label: 'Completed', cls: 'bg-green-50 text-green-700 border-green-200', spin: false },
  scanning:  { label: 'Scanning…', cls: 'bg-blue-50  text-blue-700  border-blue-200',  spin: true  },
  FAILED:    { label: 'Failed',    cls: 'bg-red-50   text-red-600   border-red-200',   spin: false },
};
const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const cfg = statusConfig[status] ?? statusConfig.COMPLETED;
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full border ${cfg.cls}`}>
      {cfg.spin ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCircle2 className="h-3 w-3" />}
      {cfg.label}
    </span>
  );
};

// ─── Risk colour ──────────────────────────────────────────────────────────────
function riskColor(score: number): string {
  if (score >= 75) return 'text-green-600';
  if (score >= 50) return 'text-yellow-600';
  return 'text-red-600';
}

// ─── Main component ───────────────────────────────────────────────────────────
const UploadProject: React.FC = () => {
  const navigate = useNavigate();
  const { setScanId } = useScan();
  const [isDragging,      setIsDragging]      = useState(false);
  const [uploadedFile,    setUploadedFile]    = useState<UploadedFile | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<string[]>(['sbom', 'vuln']);
  const [repoTab,         setRepoTab]         = useState<'github' | 'gitlab'>('github');
  const [repoUrl,         setRepoUrl]         = useState('');
  const [phase,           setPhase]           = useState<'idle' | 'uploading' | 'scanning' | 'done' | 'error'>('idle');
  const [errorMsg,        setErrorMsg]        = useState('');
  const [scanResult,      setScanResult]      = useState<any>(null);
  const [recentScans,     setRecentScans]     = useState<RecentScan[]>([]);
  const [loadingHistory,  setLoadingHistory]  = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load scan history on mount
  useEffect(() => {
    apiRecentScans()
      .then(setRecentScans)
      .finally(() => setLoadingHistory(false));
  }, []);

  const fmtBytes = (b: number) =>
    b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`;

  const handleDragOver  = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop      = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setIsDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) { setUploadedFile({ name: f.name, size: f.size, raw: f }); setPhase('idle'); setErrorMsg(''); }
  };
  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) { setUploadedFile({ name: f.name, size: f.size, raw: f }); setPhase('idle'); setErrorMsg(''); }
  };
  const toggleOption = (id: string) =>
    setSelectedOptions(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const handleStartAnalysis = async () => {
    if (!uploadedFile) return;
    setPhase('uploading');
    setErrorMsg('');
    setScanResult(null);
    try {
      // Step 1: upload
      const { fileName } = await apiUpload(uploadedFile.raw);
      // Step 2: scan
      setPhase('scanning');
      const result = await apiScan(fileName);
      setScanResult(result);
      setPhase('done');
      if (result.scanId) setScanId(result.scanId);
      // Refresh history
      const updated = await apiRecentScans();
      setRecentScans(updated);
    } catch (err: any) {
      setErrorMsg(err.message ?? 'Something went wrong.');
      setPhase('error');
    }
  };

  const isRunning = phase === 'uploading' || phase === 'scanning';

  return (
    <div className="min-h-full bg-gray-50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8">

      {/* HERO */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-100 px-3 py-1 rounded-full">
            <Zap className="h-3 w-3" /> Supply Chain Security Analysis
          </span>
        </div>
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Secure Your Software Supply Chain</h1>
        <p className="mt-2 text-base text-gray-500 max-w-2xl">
          Upload a dependency manifest, detect vulnerabilities via OSV.dev, calculate risk score, and export reports.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* LEFT COLUMN */}
        <div className="xl:col-span-2 space-y-6">

          {/* SCAN RESULT BANNER */}
          {phase === 'done' && scanResult && (
            <div className="bg-white rounded-2xl border border-green-200 shadow-sm p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  <span className="font-bold text-gray-900 text-sm">Scan Completed</span>
                </div>
                <button onClick={() => navigate(`/risk`)} className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
                  View Full Report <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Total Deps',   value: scanResult.summary?.totalDependencies   ?? 0, color: 'text-gray-900' },
                  { label: 'Vulnerable',   value: scanResult.summary?.vulnerablePackages   ?? 0, color: 'text-orange-600' },
                  { label: 'Risk Score',   value: `${scanResult.summary?.riskScore ?? 0}/100`, color: riskColor(scanResult.summary?.riskScore ?? 0) },
                  { label: 'Status',       value: scanResult.summary?.securityStatus ?? '—',    color: 'text-indigo-600' },
                ].map(({ label, value, color }) => (
                  <div key={label} className="bg-gray-50 rounded-xl p-3 text-center border border-gray-100">
                    <p className={`text-lg font-bold ${color}`}>{value}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{label}</p>
                  </div>
                ))}
              </div>
              {(scanResult.summary?.criticalCount > 0 || scanResult.summary?.highCount > 0) && (
                <div className="mt-3 flex gap-2">
                  {scanResult.summary?.criticalCount > 0 && (
                    <span className="text-xs font-bold text-red-600 bg-red-50 border border-red-100 px-2.5 py-1 rounded-full flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3" /> {scanResult.summary.criticalCount} Critical
                    </span>
                  )}
                  {scanResult.summary?.highCount > 0 && (
                    <span className="text-xs font-bold text-orange-600 bg-orange-50 border border-orange-100 px-2.5 py-1 rounded-full">
                      {scanResult.summary.highCount} High
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ERROR BANNER */}
          {phase === 'error' && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-red-700">Scan Failed</p>
                <p className="text-xs text-red-600 mt-0.5">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* UPLOAD CARD */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-50 rounded-xl"><FolderOpen className="h-5 w-5 text-indigo-600" /></div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Local Project Upload</h2>
                  <p className="text-xs text-gray-400">Upload a dependency manifest file from your machine</p>
                </div>
              </div>
              <span className="flex items-center gap-1.5 text-xs font-semibold text-green-700 bg-green-50 border border-green-200 px-3 py-1 rounded-full">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-pulse" /> Ready for Scan
              </span>
            </div>
            <div className="p-6 space-y-5">

              {/* Drop Zone */}
              <div
                onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}
                onClick={() => !uploadedFile && !isRunning && fileInputRef.current?.click()}
                className={[
                  'relative rounded-xl border-2 border-dashed transition-all duration-200',
                  'flex flex-col items-center justify-center gap-4 min-h-[200px] px-6 py-10',
                  isDragging ? 'border-indigo-400 bg-indigo-50/60 cursor-copy'
                    : uploadedFile ? 'border-green-300 bg-green-50/40 cursor-default'
                    : 'border-gray-200 bg-gray-50/60 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer',
                ].join(' ')}
              >
                <input ref={fileInputRef} type="file" className="hidden" accept=".json,.txt,.xml,.lock,.toml" onChange={handleFileChange} />

                {isRunning ? (
                  <div className="flex flex-col items-center gap-3">
                    <Loader2 className="h-12 w-12 text-indigo-500 animate-spin" />
                    <p className="text-sm font-semibold text-gray-700">
                      {phase === 'uploading' ? 'Uploading file…' : 'Scanning dependencies via OSV.dev…'}
                    </p>
                    <p className="text-xs text-gray-400">This may take a few seconds</p>
                  </div>
                ) : uploadedFile ? (
                  <div className="flex flex-col items-center gap-3 w-full max-w-sm">
                    <div className="p-4 bg-green-100 rounded-2xl"><CheckCircle2 className="h-10 w-10 text-green-600" /></div>
                    <div className="text-center">
                      <p className="font-semibold text-gray-900 text-sm">{uploadedFile.name}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{fmtBytes(uploadedFile.size)}</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); setUploadedFile(null); setPhase('idle'); }}
                      className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-red-500 transition-colors">
                      <X className="h-3.5 w-3.5" /> Remove file
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="p-5 rounded-2xl bg-white border border-gray-200 shadow-sm">
                      <UploadCloud className="h-12 w-12 text-gray-400" />
                    </div>
                    <div className="text-center space-y-1">
                      <p className="text-sm font-semibold text-gray-700">Drag &amp; drop your manifest file</p>
                      <p className="text-xs text-gray-400">or <span className="text-indigo-600 font-semibold">browse files</span></p>
                    </div>
                    <div className="flex flex-wrap gap-2 justify-center">
                      {MANIFEST_TYPES.map(m => (
                        <span key={m.name} className="text-[11px] font-semibold bg-white border border-gray-200 text-gray-500 px-2.5 py-1 rounded-lg shadow-sm">{m.name}</span>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-3">
                <button onClick={() => fileInputRef.current?.click()} disabled={isRunning}
                  className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors">
                  <UploadCloud className="h-4 w-4" /> Select File
                </button>
                <button onClick={handleStartAnalysis} disabled={!uploadedFile || isRunning}
                  className={['flex-1 flex items-center justify-center gap-2 text-sm font-semibold py-2.5 rounded-xl transition-colors border',
                    uploadedFile && !isRunning
                      ? 'bg-green-600 hover:bg-green-500 text-white border-green-600 shadow-sm'
                      : 'bg-gray-50 text-gray-300 border-gray-200 cursor-not-allowed'].join(' ')}>
                  {isRunning ? <><Loader2 className="h-4 w-4 animate-spin" /> {phase === 'uploading' ? 'Uploading…' : 'Scanning…'}</> : <><FileSearch className="h-4 w-4" /> Start Analysis</>}
                </button>
              </div>
            </div>
          </div>

          {/* REPOSITORY CARD */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
              <div className="p-2 bg-gray-100 rounded-xl"><Link2 className="h-5 w-5 text-gray-600" /></div>
              <div><h2 className="text-sm font-bold text-gray-900">Repository Analysis</h2>
                <p className="text-xs text-gray-400">Analyze a remote Git repository directly</p></div>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
                {(['github', 'gitlab'] as const).map(tab => (
                  <button key={tab} onClick={() => setRepoTab(tab)}
                    className={['flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-lg transition-all',
                      repoTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'].join(' ')}>
                    {tab === 'github' ? <GitBranch className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5 text-orange-500" />}
                    {tab === 'github' ? 'GitHub' : 'GitLab'}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
                    {repoTab === 'github' ? <GitBranch className="h-4 w-4 text-gray-400" /> : <Globe className="h-4 w-4 text-orange-400" />}
                  </div>
                  <input type="url" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder={repoTab === 'github' ? 'https://github.com/owner/repository' : 'https://gitlab.com/owner/repository'}
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl bg-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400" />
                </div>
                <button className="flex items-center gap-2 bg-gray-900 hover:bg-gray-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl whitespace-nowrap">
                  <RefreshCw className="h-3.5 w-3.5" /> Clone &amp; Analyze
                </button>
              </div>
              <p className="text-[11px] text-gray-400">Remote repo analysis coming soon. Use local upload for now.</p>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">

          {/* SCAN CONFIG */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center gap-3 px-6 py-4 border-b border-gray-100">
              <div className="p-2 bg-purple-50 rounded-xl"><Search className="h-5 w-5 text-purple-600" /></div>
              <div><h2 className="text-sm font-bold text-gray-900">Scan Configuration</h2>
                <p className="text-xs text-gray-400">Select analysis modules to run</p></div>
            </div>
            <div className="p-4 space-y-2">
              {SCAN_OPTIONS.map(opt => {
                const active = selectedOptions.includes(opt.id);
                return (
                  <button key={opt.id} onClick={() => toggleOption(opt.id)}
                    className={['w-full flex items-start gap-3 p-3.5 rounded-xl border text-left transition-all',
                      active ? 'border-indigo-200 bg-indigo-50/60' : 'border-gray-100 bg-gray-50/50 hover:border-gray-200'].join(' ')}>
                    <div className={`p-2 rounded-lg shrink-0 ${active ? opt.iconBg : 'bg-gray-100'}`}>
                      <opt.icon className={`h-4 w-4 ${active ? opt.iconColor : 'text-gray-400'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`text-xs font-bold truncate ${active ? 'text-gray-900' : 'text-gray-600'}`}>{opt.title}</p>
                        <div className={`h-4 w-4 rounded border-2 shrink-0 flex items-center justify-center transition-colors ${active ? 'border-indigo-600 bg-indigo-600' : 'border-gray-300 bg-white'}`}>
                          {active && <svg className="h-2.5 w-2.5 text-white" viewBox="0 0 10 8" fill="none"><path d="M1 4l3 3 5-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                        </div>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">{opt.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="px-4 pb-4">
              <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-700">{selectedOptions.length} module{selectedOptions.length !== 1 ? 's' : ''} selected</span>
                <button onClick={() => setSelectedOptions(selectedOptions.length === SCAN_OPTIONS.length ? [] : SCAN_OPTIONS.map(o => o.id))}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                  {selectedOptions.length === SCAN_OPTIONS.length ? 'Deselect all' : 'Select all'}
                </button>
              </div>
            </div>
          </div>

          {/* RECENT SCANS — live from API */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-green-50 rounded-xl"><Clock className="h-5 w-5 text-green-600" /></div>
                <div><h2 className="text-sm font-bold text-gray-900">Recent Scans</h2>
                  <p className="text-xs text-gray-400">Your last scans from the server</p></div>
              </div>
              <button onClick={() => navigate('/risk')} className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 flex items-center gap-0.5">
                View all <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="divide-y divide-gray-100">
              {loadingHistory ? (
                <div className="flex items-center justify-center py-8 gap-2 text-gray-400">
                  <Loader2 className="h-4 w-4 animate-spin" /><span className="text-xs">Loading history…</span>
                </div>
              ) : recentScans.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400">
                  <Info className="h-5 w-5" />
                  <p className="text-xs">No scans yet. Upload a file to get started.</p>
                </div>
              ) : (
                recentScans.slice(0, 5).map(scan => (
                  <div key={scan._id} onClick={() => navigate('/risk')}
                    className="px-5 py-3.5 hover:bg-gray-50 cursor-pointer transition-colors group">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="p-1.5 bg-gray-100 group-hover:bg-indigo-50 rounded-lg shrink-0">
                          <Package className="h-3.5 w-3.5 text-gray-500 group-hover:text-indigo-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-gray-900 truncate">{scan.projectName}</p>
                          <p className="text-[10px] text-gray-400">{scan.fileName} · {scan.fileType}</p>
                        </div>
                      </div>
                      <StatusBadge status={scan.scanStatus} />
                    </div>
                    <div className="flex items-center gap-2 ml-7">
                      <span className={`text-xs font-bold ${riskColor(scan.riskScore)}`}>
                        Score: {scan.riskScore}
                      </span>
                      {scan.criticalCount > 0 && (
                        <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <AlertTriangle className="h-2.5 w-2.5" /> {scan.criticalCount} critical
                        </span>
                      )}
                      <span className="text-[10px] text-gray-400 ml-auto">
                        {new Date(scan.scanDate).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default UploadProject;
