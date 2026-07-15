import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Trash2, Eye, Download, Calendar, ChevronLeft,
  ChevronRight, ShieldAlert, AlertCircle,
  CheckCircle2, Loader2, RefreshCcw, Filter, X,
  FileText,
} from 'lucide-react';
import { api, getToken } from '../hooks/useApi';
import { useScan } from '../context/ScanContext';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ScanRow {
  _id: string;
  projectName: string;
  fileName: string;
  fileType: string;
  scanDate: string;
  createdAt: string;
  totalDependencies: number;
  vulnerablePackages: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  scanStatus: string;
  riskScore: number;
  securityStatus: string;
}

interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function riskColor(score: number) {
  if (score >= 75) return 'text-green-600';
  if (score >= 50) return 'text-yellow-600';
  return 'text-red-600';
}

function riskRingColor(score: number) {
  if (score >= 75) return '#10b981';
  if (score >= 50) return '#f59e0b';
  return '#ef4444';
}

function statusBadge(status: string) {
  switch (status) {
    case 'COMPLETED': return 'bg-green-50 text-green-700 border-green-200';
    case 'FAILED':    return 'bg-red-50 text-red-700 border-red-200';
    default:          return 'bg-gray-100 text-gray-600 border-gray-200';
  }
}

async function triggerDownload(url: string, filename: string) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

// ─── Confirm dialog ───────────────────────────────────────────────────────────

const ConfirmDialog: React.FC<{
  projectName: string;
  onConfirm: () => void;
  onCancel: () => void;
  deleting: boolean;
}> = ({ projectName, onConfirm, onCancel, deleting }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
    <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 max-w-md w-full">
      <div className="flex items-start gap-4 mb-6">
        <div className="p-3 bg-red-50 rounded-2xl border border-red-100 shrink-0">
          <Trash2 className="h-6 w-6 text-red-500" />
        </div>
        <div>
          <h3 className="text-base font-extrabold text-gray-900">Delete Scan</h3>
          <p className="text-sm text-gray-500 mt-1 leading-relaxed">
            Are you sure you want to delete the scan for{' '}
            <span className="font-bold text-gray-800">{projectName}</span>?
            This will also delete any associated reports. This action cannot be undone.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-3">
        <button
          onClick={onCancel}
          disabled={deleting}
          className="px-4 py-2.5 text-sm font-semibold text-gray-700 bg-gray-100
            hover:bg-gray-200 rounded-xl transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={deleting}
          className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white
            bg-red-600 hover:bg-red-700 rounded-xl transition-colors disabled:opacity-50"
        >
          {deleting
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Deleting…</>
            : <><Trash2 className="h-4 w-4" /> Delete</>}
        </button>
      </div>
    </div>
  </div>
);

// ─── Score ring ───────────────────────────────────────────────────────────────

const ScoreRing: React.FC<{ score: number }> = ({ score }) => {
  const circ = 2 * Math.PI * 14;
  const offset = circ - (circ * score / 100);
  return (
    <div className="relative flex items-center justify-center" style={{ width: 40, height: 40 }}>
      <svg width="40" height="40" className="rotate-[-90deg]">
        <circle cx="20" cy="20" r="14" fill="none" stroke="#f1f5f9" strokeWidth="4" />
        <circle cx="20" cy="20" r="14" fill="none"
          stroke={riskRingColor(score)} strokeWidth="4"
          strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" />
      </svg>
      <span className={`absolute text-[10px] font-extrabold ${riskColor(score)}`}>{score}</span>
    </div>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

const ScanHistory: React.FC = () => {
  const navigate  = useNavigate();
  const { setScanId } = useScan();

  // Data
  const [scans,       setScans]       = useState<ScanRow[]>([]);
  const [pagination,  setPagination]  = useState<Pagination>({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');

  // Filters
  const [search,    setSearch]    = useState('');
  const [severity,  setSeverity]  = useState('');
  const [status,    setStatus]    = useState('');
  const [fromDate,  setFromDate]  = useState('');
  const [toDate,    setToDate]    = useState('');
  const [sort,      setSort]      = useState('createdAt');
  const [order,     setOrder]     = useState<'asc' | 'desc'>('desc');
  const [page,      setPage]      = useState(1);

  // Delete
  const [confirmScan, setConfirmScan] = useState<ScanRow | null>(null);
  const [deleting,    setDeleting]    = useState(false);

  // Download in progress per scan
  const [dlState, setDlState] = useState<Record<string, boolean>>({});

  // Toast
  const [toast, setToast] = useState({ msg: '', kind: 'success' as 'success' | 'error', visible: false });
  const showToast = useCallback((msg: string, kind: 'success' | 'error') => {
    setToast({ msg, kind, visible: true });
    setTimeout(() => setToast(t => ({ ...t, visible: false })), 3500);
  }, []);

  // ── Fetch ─────────────────────────────────────────────────────────────────
  const fetchScans = useCallback(() => {
    setLoading(true);
    setError('');

    const params = new URLSearchParams();
    params.set('page',  String(page));
    params.set('limit', String(pagination.limit));
    params.set('sort',  sort);
    params.set('order', order);
    if (search)   params.set('search',   search);
    if (severity) params.set('severity', severity);
    if (status)   params.set('status',   status);
    if (fromDate) params.set('from',     fromDate);
    if (toDate)   params.set('to',       toDate);

    api.get<{ success: boolean; pagination: Pagination; scans: ScanRow[] }>(
      `/api/scans?${params.toString()}`
    )
      .then(res => {
        setScans(res.scans ?? []);
        setPagination(res.pagination);
      })
      .catch(e => setError(e.message ?? 'Failed to load scan history.'))
      .finally(() => setLoading(false));
  }, [page, sort, order, search, severity, status, fromDate, toDate, pagination.limit]);

  useEffect(() => { fetchScans(); }, [fetchScans]);

  // Reset to page 1 when filters change
  const applyFilter = () => { setPage(1); };

  // ── Delete ────────────────────────────────────────────────────────────────
  const handleDelete = async () => {
    if (!confirmScan) return;
    setDeleting(true);
    try {
      await api.del(`/api/scans/${confirmScan._id}`);
      showToast(`Scan for "${confirmScan.projectName}" deleted.`, 'success');
      setConfirmScan(null);
      // If we deleted the current scan in context, clear it
      fetchScans();
    } catch (e: any) {
      showToast(e.message ?? 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  // ── View scan — set context and navigate ──────────────────────────────────
  const handleView = (scan: ScanRow) => {
    setScanId(scan._id);
    navigate('/risk');
  };

  // ── Download PDF ──────────────────────────────────────────────────────────
  const handleDownload = async (scan: ScanRow) => {
    setDlState(s => ({ ...s, [scan._id]: true }));
    try {
      await triggerDownload(
        `/api/scans/${scan._id}/export/pdf`,
        `vulnsight-${scan.projectName.replace(/\s+/g, '-')}.pdf`
      );
    } catch (e: any) {
      showToast(`Download failed: ${e.message}`, 'error');
    } finally {
      setDlState(s => ({ ...s, [scan._id]: false }));
    }
  };

  // ── Sort toggle ───────────────────────────────────────────────────────────
  const toggleSort = (field: string) => {
    if (sort === field) {
      setOrder(o => o === 'desc' ? 'asc' : 'desc');
    } else {
      setSort(field);
      setOrder('desc');
    }
    setPage(1);
  };

  const SortBtn: React.FC<{ field: string; label: string }> = ({ field, label }) => (
    <button onClick={() => toggleSort(field)}
      className={`flex items-center gap-1 text-xs font-bold uppercase tracking-wider
        transition-colors hover:text-indigo-600
        ${sort === field ? 'text-indigo-600' : 'text-gray-500'}`}>
      {label}
      <span className="text-[10px]">{sort === field ? (order === 'desc' ? '↓' : '↑') : ''}</span>
    </button>
  );

  const hasFilters = search || severity || status || fromDate || toDate;

  const clearFilters = () => {
    setSearch(''); setSeverity(''); setStatus('');
    setFromDate(''); setToDate(''); setPage(1);
  };

  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">

      {/* Toast */}
      <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-3.5
        rounded-2xl shadow-xl border transition-all duration-300
        ${toast.visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}
        ${toast.kind === 'success' ? 'bg-white border-green-200 text-green-800' : 'bg-white border-red-200 text-red-800'}`}>
        {toast.kind === 'success'
          ? <CheckCircle2 className="h-5 w-5 text-green-500 shrink-0" />
          : <AlertCircle  className="h-5 w-5 text-red-500 shrink-0" />}
        <span className="text-sm font-semibold">{toast.msg}</span>
      </div>

      {/* Confirm dialog */}
      {confirmScan && (
        <ConfirmDialog
          projectName={confirmScan.projectName}
          onConfirm={handleDelete}
          onCancel={() => setConfirmScan(null)}
          deleting={deleting}
        />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">
            Security History
          </p>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-1">
            Scan History
          </h1>
          <p className="text-sm text-gray-500">
            All your past vulnerability scans.
            {pagination.total > 0 && (
              <span className="ml-2 font-semibold text-gray-700">{pagination.total} total</span>
            )}
          </p>
        </div>
        <button onClick={fetchScans} disabled={loading}
          className="flex items-center gap-2 bg-white border border-gray-200 text-gray-700
            hover:bg-gray-50 text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-all
            disabled:opacity-50 shrink-0">
          <RefreshCcw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Filter bar */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6">
        <div className="flex flex-wrap gap-3 items-end">

          {/* Search */}
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && applyFilter()}
                placeholder="Project name…"
                className="w-full pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50
                  focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400"
              />
            </div>
          </div>

          {/* Severity filter */}
          <div className="min-w-[130px]">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              Severity
            </label>
            <select value={severity} onChange={e => { setSeverity(e.target.value); applyFilter(); }}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50
                focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer">
              <option value="">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {/* Status filter */}
          <div className="min-w-[130px]">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              Status
            </label>
            <select value={status} onChange={e => { setStatus(e.target.value); applyFilter(); }}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50
                focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer">
              <option value="">All</option>
              <option value="COMPLETED">Completed</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>

          {/* Date range */}
          <div className="min-w-[130px]">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              From
            </label>
            <input type="date" value={fromDate}
              onChange={e => { setFromDate(e.target.value); applyFilter(); }}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50
                focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer" />
          </div>
          <div className="min-w-[130px]">
            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
              To
            </label>
            <input type="date" value={toDate}
              onChange={e => { setToDate(e.target.value); applyFilter(); }}
              className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl bg-gray-50
                focus:outline-none focus:ring-2 focus:ring-indigo-400 cursor-pointer" />
          </div>

          {/* Apply + Clear */}
          <div className="flex gap-2">
            <button onClick={applyFilter}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white
                bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors">
              <Filter className="h-3.5 w-3.5" /> Apply
            </button>
            {hasFilters && (
              <button onClick={clearFilters}
                className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold
                  text-gray-500 hover:text-red-600 border border-gray-200 hover:border-red-200
                  rounded-xl transition-colors">
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">

        {/* Loading overlay */}
        {loading && (
          <div className="flex items-center justify-center py-20 gap-3 text-gray-400">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
            <span className="text-sm font-semibold">Loading scans…</span>
          </div>
        )}

        {/* Empty state */}
        {!loading && scans.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 gap-4 text-gray-400">
            <div className="p-5 bg-gray-50 rounded-3xl border border-gray-100">
              <FileText className="h-10 w-10 text-gray-300" />
            </div>
            <div className="text-center">
              <p className="text-base font-bold text-gray-600">
                {hasFilters ? 'No scans match your filters' : 'No scans yet'}
              </p>
              <p className="text-sm text-gray-400 mt-1">
                {hasFilters
                  ? 'Try adjusting the filters above.'
                  : 'Upload a dependency file to run your first scan.'}
              </p>
            </div>
            {hasFilters && (
              <button onClick={clearFilters}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 underline">
                Clear all filters
              </button>
            )}
          </div>
        )}

        {/* Table rows */}
        {!loading && scans.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="px-5 py-4">
                    <SortBtn field="projectName" label="Project" />
                  </th>
                  <th className="px-5 py-4">
                    <SortBtn field="scanDate" label="Date" />
                  </th>
                  <th className="px-5 py-4">
                    <SortBtn field="riskScore" label="Risk" />
                  </th>
                  <th className="px-5 py-4 hidden lg:table-cell">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Severity</span>
                  </th>
                  <th className="px-5 py-4 hidden md:table-cell">
                    <SortBtn field="totalDependencies" label="Deps" />
                  </th>
                  <th className="px-5 py-4">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Status</span>
                  </th>
                  <th className="px-5 py-4 text-right">
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {scans.map(scan => (
                  <tr key={scan._id}
                    className="hover:bg-gray-50/60 transition-colors group">

                    {/* Project */}
                    <td className="px-5 py-4">
                      <p className="text-sm font-bold text-gray-900 truncate max-w-[180px]">
                        {scan.projectName}
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5 font-mono">
                        {scan.fileType}
                      </p>
                    </td>

                    {/* Date */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 text-sm text-gray-600">
                        <Calendar className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                        <span>{new Date(scan.scanDate).toLocaleDateString()}</span>
                      </div>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {new Date(scan.scanDate).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </td>

                    {/* Risk score ring */}
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        <ScoreRing score={scan.riskScore} />
                        <span className={`text-xs font-bold hidden xl:block ${riskColor(scan.riskScore)}`}>
                          {scan.securityStatus}
                        </span>
                      </div>
                    </td>

                    {/* Severity counts */}
                    <td className="px-5 py-4 hidden lg:table-cell">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {scan.criticalCount > 0 && (
                          <span className="flex items-center gap-0.5 text-[10px] font-bold
                            text-red-600 bg-red-50 border border-red-100 px-2 py-0.5 rounded-full">
                            <ShieldAlert className="h-2.5 w-2.5" />{scan.criticalCount}C
                          </span>
                        )}
                        {scan.highCount > 0 && (
                          <span className="text-[10px] font-bold text-orange-600 bg-orange-50
                            border border-orange-100 px-2 py-0.5 rounded-full">
                            {scan.highCount}H
                          </span>
                        )}
                        {scan.mediumCount > 0 && (
                          <span className="text-[10px] font-bold text-yellow-600 bg-yellow-50
                            border border-yellow-100 px-2 py-0.5 rounded-full">
                            {scan.mediumCount}M
                          </span>
                        )}
                        {scan.lowCount > 0 && (
                          <span className="text-[10px] font-bold text-green-600 bg-green-50
                            border border-green-100 px-2 py-0.5 rounded-full">
                            {scan.lowCount}L
                          </span>
                        )}
                        {scan.criticalCount === 0 && scan.highCount === 0 &&
                          scan.mediumCount === 0 && scan.lowCount === 0 && (
                          <span className="text-[10px] font-bold text-green-600 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Clean
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Deps */}
                    <td className="px-5 py-4 hidden md:table-cell">
                      <div className="text-sm text-gray-700 font-semibold">
                        {scan.totalDependencies}
                      </div>
                      <p className="text-[11px] text-gray-400">
                        {scan.vulnerablePackages} vuln
                      </p>
                    </td>

                    {/* Status */}
                    <td className="px-5 py-4">
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border
                        ${statusBadge(scan.scanStatus)}`}>
                        {scan.scanStatus}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* View */}
                        <button
                          onClick={() => handleView(scan)}
                          title="View risk assessment"
                          className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50
                            rounded-lg transition-colors">
                          <Eye className="h-4 w-4" />
                        </button>

                        {/* Download PDF */}
                        <button
                          onClick={() => handleDownload(scan)}
                          disabled={!!dlState[scan._id]}
                          title="Download PDF report"
                          className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50
                            rounded-lg transition-colors disabled:opacity-50">
                          {dlState[scan._id]
                            ? <Loader2 className="h-4 w-4 animate-spin" />
                            : <Download className="h-4 w-4" />}
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => setConfirmScan(scan)}
                          title="Delete scan"
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50
                            rounded-lg transition-colors">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && pagination.totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3
            px-5 py-4 border-t border-gray-100 bg-gray-50/50">
            <p className="text-xs text-gray-500 font-medium">
              Showing {((page - 1) * pagination.limit) + 1}–
              {Math.min(page * pagination.limit, pagination.total)} of {pagination.total} scans
            </p>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-lg border border-gray-200 text-gray-500
                  hover:bg-white hover:border-indigo-300 hover:text-indigo-600
                  disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                <ChevronLeft className="h-4 w-4" />
              </button>

              {/* Page numbers */}
              {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                let p: number;
                if (pagination.totalPages <= 5) {
                  p = i + 1;
                } else if (page <= 3) {
                  p = i + 1;
                } else if (page >= pagination.totalPages - 2) {
                  p = pagination.totalPages - 4 + i;
                } else {
                  p = page - 2 + i;
                }
                return (
                  <button key={p} onClick={() => setPage(p)}
                    className={`w-8 h-8 rounded-lg text-sm font-bold transition-all
                      ${p === page
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'border border-gray-200 text-gray-600 hover:bg-white hover:border-indigo-300 hover:text-indigo-600'}`}>
                    {p}
                  </button>
                );
              })}

              <button
                onClick={() => setPage(p => Math.min(pagination.totalPages, p + 1))}
                disabled={page === pagination.totalPages}
                className="p-2 rounded-lg border border-gray-200 text-gray-500
                  hover:bg-white hover:border-indigo-300 hover:text-indigo-600
                  disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ScanHistory;
