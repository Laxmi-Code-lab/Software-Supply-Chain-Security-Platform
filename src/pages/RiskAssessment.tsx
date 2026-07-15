import React, { useEffect, useState } from 'react';
import { ShieldAlert, ChevronRight, Package, AlertCircle, Loader2, Info } from 'lucide-react';
import { useScan } from '../context/ScanContext';
import { api } from '../hooks/useApi';

const SEV_CONFIG: Record<string, { color: string; bg: string; border: string; bar: string }> = {
  CRITICAL: { color: 'text-red-600',    bg: 'bg-red-50',    border: 'border-red-100',    bar: 'from-red-500 to-red-400'    },
  HIGH:     { color: 'text-orange-600', bg: 'bg-orange-50', border: 'border-orange-100', bar: 'from-orange-500 to-orange-400' },
  MEDIUM:   { color: 'text-yellow-600', bg: 'bg-yellow-50', border: 'border-yellow-100', bar: 'from-yellow-500 to-yellow-400' },
  LOW:      { color: 'text-green-600',  bg: 'bg-green-50',  border: 'border-green-100',  bar: 'from-green-500 to-green-400'  },
};

const RiskAssessment: React.FC = () => {
  const { scanId } = useScan();
  const [risk,    setRisk]    = useState<any>(null);
  const [scan,    setScan]    = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  useEffect(() => {
    if (!scanId) return;
    setLoading(true); setError('');
    Promise.all([
      api.get<any>(`/api/scans/${scanId}/risk`),
      api.get<any>(`/api/scans/${scanId}`),
    ]).then(([r, s]) => { setRisk(r); setScan(s.scan); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [scanId]);

  const riskScore = risk?.riskScore ?? 0;
  const ringOffset = 477.5 - (477.5 * (riskScore / 100));
  const total = (risk?.criticalCount ?? 0) + (risk?.highCount ?? 0) + (risk?.mediumCount ?? 0) + (risk?.lowCount ?? 0);

  const bars = [
    { label: 'Critical', key: 'criticalCount', range: 'CVSS 9.0-10.0', sev: 'CRITICAL' },
    { label: 'High',     key: 'highCount',     range: 'CVSS 7.0-8.9',  sev: 'HIGH'     },
    { label: 'Medium',   key: 'mediumCount',   range: 'CVSS 4.0-6.9',  sev: 'MEDIUM'   },
    { label: 'Low',      key: 'lowCount',      range: 'CVSS 0.1-3.9',  sev: 'LOW'      },
  ];

  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">
      <div className="mb-8">
        <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">Security Analysis</p>
        <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-2">Risk Assessment</h1>
        <p className="text-sm text-gray-500 max-w-2xl">Deep analysis of exposed CVEs, severity calculations, and business impact risk.</p>
      </div>

      {!scanId && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3 mb-6">
          <Info className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-amber-800">No scan selected</p>
            <p className="text-xs text-amber-700 mt-1">Upload and analyse a file first, then return here to see real risk data.</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center h-48 gap-3 text-gray-400">
          <Loader2 className="h-6 w-6 animate-spin" /><span>Loading risk data…</span>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-center gap-3 mb-6">
          <AlertCircle className="h-5 w-5 text-red-500" />
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      {!loading && !error && risk && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
            {/* Health Score Ring */}
            <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 flex flex-col items-center justify-center">
              <h2 className="text-lg font-extrabold text-gray-900 mb-6 self-start">Project Health Score</h2>
              <div className="relative flex items-center justify-center mb-6">
                <svg width="180" height="180" className="rotate-[-90deg]">
                  <circle cx="90" cy="90" r="76" fill="none" stroke="#f1f5f9" strokeWidth="14" />
                  <circle cx="90" cy="90" r="76" fill="none"
                    stroke={riskScore >= 75 ? '#10b981' : riskScore >= 50 ? '#f59e0b' : '#ef4444'}
                    strokeWidth="14" strokeDasharray="477.5" strokeDashoffset={ringOffset} strokeLinecap="round" />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-5xl font-black text-gray-900">{riskScore}<span className="text-2xl text-gray-400">/100</span></span>
                  <span className={`text-xs font-bold mt-2 uppercase tracking-widest px-3 py-1 rounded-full border
                    ${riskScore >= 75 ? 'bg-green-50 text-green-700 border-green-200' :
                      riskScore >= 50 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                      'bg-red-50 text-red-700 border-red-200'}`}>
                    {risk.securityStatus}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 w-full mt-2">
                <div className="bg-gray-50 rounded-xl p-3 text-center border border-gray-100">
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">File</p>
                  <p className="text-sm font-bold text-gray-700 truncate">{scan?.fileName ?? '—'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 text-center border border-gray-100">
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">Ecosystem</p>
                  <p className="text-sm font-bold text-gray-700">{scan?.fileType ?? '—'}</p>
                </div>
              </div>
            </div>

            {/* Severity Breakdown */}
            <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100">
              <h2 className="text-lg font-extrabold text-gray-900 mb-6">CVE Severity Breakdown</h2>
              <div className="space-y-6">
                {bars.map(({ label, key, range, sev }) => {
                  const count = risk?.[key] ?? 0;
                  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                  const cfg = SEV_CONFIG[sev];
                  return (
                    <div key={key}>
                      <div className="flex justify-between items-end mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`w-3 h-3 rounded-full bg-gradient-to-r ${cfg.bar}`} />
                          <span className="text-sm font-bold text-gray-900">{label} <span className="text-gray-400 text-xs ml-1 font-medium">({range})</span></span>
                        </div>
                        <span className={`text-sm font-bold ${cfg.color}`}>{count} Issues <span className="text-gray-400 font-medium">({pct}%)</span></span>
                      </div>
                      <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                        <div className={`h-full bg-gradient-to-r ${cfg.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CVE Findings Table */}
          <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100">
            <h2 className="text-lg font-extrabold text-gray-900 mb-6">Key Findings</h2>
            {scan?.results?.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-8">No vulnerabilities found in this scan.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4">
                {scan?.results?.flatMap((pkg: any) =>
                  pkg.vulnerabilities.map((v: any) => {
                    const cveId = v.aliases?.find((a: string) => a.startsWith('CVE-')) ?? v.id;
                    const sev = v.severity ?? 'UNKNOWN';
                    const cfg = SEV_CONFIG[sev.toUpperCase()] ?? SEV_CONFIG.MEDIUM;
                    return (
                      <div key={`${pkg.package}-${v.id}`}
                        className="flex flex-col md:flex-row items-start md:items-center justify-between p-5 rounded-2xl border border-gray-100 hover:border-indigo-200 hover:bg-indigo-50/20 transition-all">
                        <div className="flex items-start gap-4">
                          <div className={`p-3 rounded-xl ${cfg.bg} ${cfg.border} border`}>
                            <ShieldAlert className={`h-5 w-5 ${cfg.color}`} />
                          </div>
                          <div>
                            <div className="flex items-center gap-3 mb-1">
                              <span className="text-sm font-bold text-gray-900">{cveId}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-gray-100 text-gray-600 border border-gray-200 flex items-center gap-1">
                                <Package className="h-3 w-3" />{pkg.package} v{pkg.version}
                              </span>
                            </div>
                            <p className="text-sm text-gray-500">{v.summary?.slice(0, 120)}</p>
                            {v.fixedVersions?.length > 0 && (
                              <p className="text-xs text-green-600 font-semibold mt-1">Fix: upgrade to {v.fixedVersions[0]}</p>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 md:mt-0 flex items-center gap-4">
                          <div className="text-right">
                            <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold mb-1">Severity</p>
                            <p className={`text-lg font-extrabold ${cfg.color}`}>{sev}</p>
                          </div>
                          <ChevronRight className="h-5 w-5 text-gray-300" />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default RiskAssessment;
