import React, { useEffect, useState } from 'react';
import { Download, ShieldAlert, AlertTriangle, Info, CheckCircle, TrendingUp, TrendingDown, Minus, FileCheck, ShieldCheck, Link, Loader2, AlertCircle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { api } from '../hooks/useApi';

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload?.length) {
    return (
      <div className="bg-white p-3 rounded-lg shadow-lg border border-gray-100">
        <p className="text-sm font-bold text-gray-900 mb-1">{label}</p>
        <p className="text-sm font-semibold text-indigo-600">Risk Score: {payload[0].value}</p>
      </div>
    );
  }
  return null;
};

const TrendBadge: React.FC<{ value: string | number; up?: boolean; neutral?: boolean }> = ({ value, up, neutral }) => {
  if (neutral) return <span className="flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md bg-gray-100 text-gray-600"><Minus className="h-3 w-3" />{value}</span>;
  return (
    <span className={`flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-md ${up ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
      {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}{value}
    </span>
  );
};

// PIE_COLORS removed (unused) — keep palette inline where needed

const Dashboard: React.FC = () => {
  const navigate   = useNavigate();
  const [summary,  setSummary]  = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [trends,   setTrends]   = useState<any[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');

  // Recent vulnerabilities widget — fetched independently so it doesn't
  // block or break the rest of the dashboard on failure
  const [recentVulns,        setRecentVulns]        = useState<any[]>([]);
  const [recentVulnsLoading, setRecentVulnsLoading] = useState(true);

  // Top vulnerable packages widget — independent fetch
  const [topPackages,        setTopPackages]        = useState<any[]>([]);
  const [topPackagesLoading, setTopPackagesLoading] = useState(true);

  // Project summary — independent fetch
  const [projects,        setProjects]        = useState<any[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get<any>('/api/dashboard/summary'),
      api.get<any>('/api/dashboard/risk-overview'),
      api.get<any>('/api/dashboard/trends'),
    ]).then(([s, o, t]) => {
      setSummary(s.summary);
      setOverview(o.riskOverview);
      setTrends((t.trends ?? []).map((d: any) => ({ name: d.date?.slice(5), score: d.riskScore })));
    }).catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // Recent vulnerabilities — independent fetch so failures don't affect the main dashboard
  useEffect(() => {
    api.get<any>('/api/dashboard/recent-vulnerabilities')
      .then(res => setRecentVulns(res.recentVulnerabilities ?? []))
      .catch(() => setRecentVulns([]))   // silently degrade — widget shows empty state
      .finally(() => setRecentVulnsLoading(false));
  }, []);

  // Top vulnerable packages — independent fetch
  useEffect(() => {
    api.get<any>('/api/dashboard/top-vulnerable-packages')
      .then(res => setTopPackages(res.topVulnerablePackages ?? []))
      .catch(() => setTopPackages([]))
      .finally(() => setTopPackagesLoading(false));
  }, []);

  // Project summary — independent fetch
  useEffect(() => {
    api.get<any>('/api/dashboard/project-summary')
      .then(res => setProjects(res.projects ?? []))
      .catch(() => setProjects([]))
      .finally(() => setProjectsLoading(false));
  }, []);

  if (loading) return (
    <div className="flex items-center justify-center h-64 gap-3 text-gray-400">
      <Loader2 className="h-6 w-6 animate-spin" /><span>Loading dashboard…</span>
    </div>
  );

  if (error) return (
    <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-2xl p-4 text-red-600">
      <AlertCircle className="h-5 w-5 shrink-0" /><p className="text-sm font-medium">{error}</p>
    </div>
  );

  const riskScore   = summary?.averageRiskScore ?? 0;
  const ringOffset  = 477.5 - (477.5 * (riskScore / 100));

  // Maps a raw severity string to a display colour set
  function severityStyle(raw: string | null) {
    if (!raw) return { dot: 'bg-gray-400', badge: 'bg-gray-100 text-gray-600 border-gray-200', label: 'Unknown' };
    const n = parseFloat(raw);
    const level = !isNaN(n)
      ? n >= 9 ? 'critical' : n >= 7 ? 'high' : n >= 4 ? 'medium' : 'low'
      : raw.toLowerCase().includes('critical') ? 'critical'
      : raw.toLowerCase().includes('high')     ? 'high'
      : raw.toLowerCase().includes('medium')   ? 'medium'
      : raw.toLowerCase().includes('low')      ? 'low'
      : 'unknown';
    const map: Record<string, { dot: string; badge: string; label: string }> = {
      critical: { dot: 'bg-red-500',    badge: 'bg-red-50 text-red-700 border-red-200',       label: 'Critical' },
      high:     { dot: 'bg-orange-500', badge: 'bg-orange-50 text-orange-700 border-orange-200', label: 'High'  },
      medium:   { dot: 'bg-yellow-500', badge: 'bg-yellow-50 text-yellow-700 border-yellow-200', label: 'Medium'},
      low:      { dot: 'bg-green-500',  badge: 'bg-green-50 text-green-700 border-green-200',   label: 'Low'   },
      unknown:  { dot: 'bg-gray-400',   badge: 'bg-gray-100 text-gray-600 border-gray-200',     label: 'N/A'   },
    };
    return map[level];
  }

  const pieData = [
    { name: 'Critical', value: overview?.critical ?? 0, color: '#ef4444' },
    { name: 'High',     value: overview?.high ?? 0,     color: '#f97316' },
    { name: 'Medium',   value: overview?.medium ?? 0,   color: '#f59e0b' },
    { name: 'Low',      value: overview?.low ?? 0,      color: '#10b981' },
  ].filter(d => d.value > 0);
  const totalRisks = pieData.reduce((a, b) => a + b.value, 0);

  return (
    <div className="min-h-full bg-gray-50/50 -m-4 md:-m-6 lg:-m-8 p-4 md:p-6 lg:p-8 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-bold text-indigo-600 uppercase tracking-widest mb-1">Executive Overview</p>
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Supply Chain Security Posture</h1>
        </div>
        <button
          onClick={() => navigate('/reports')}
          className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-all">
          <Download className="h-4 w-4" /> Export Report
        </button>
      </div>

      {/* ROW 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Health Score */}
        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex flex-col items-center justify-center">
          <div className="flex items-center gap-2 self-start mb-4">
            <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Live Monitor</span>
          </div>
          <div className="mb-4 relative flex items-center justify-center">
            <svg width="180" height="180" className="rotate-[-90deg]">
              <circle cx="90" cy="90" r="76" fill="none" stroke="#f1f5f9" strokeWidth="16" />
              <circle cx="90" cy="90" r="76" fill="none" stroke="#3b82f6" strokeWidth="16"
                strokeDasharray="477.5" strokeDashoffset={ringOffset} strokeLinecap="round" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-5xl font-black text-gray-900">{riskScore}</span>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Avg Risk Score</span>
            </div>
          </div>
          <p className="text-sm font-semibold text-gray-600 text-center">{summary?.totalScans ?? 0} scans · {summary?.totalDependencies ?? 0} dependencies analysed</p>
        </div>

        {/* Severity Cards */}
        <div className="lg:col-span-2 grid grid-cols-2 gap-4">
          {[
            { label: 'Critical', value: overview?.critical ?? 0, Icon: ShieldAlert, bg: 'bg-red-50',    icon: 'text-red-600'    },
            { label: 'High',     value: overview?.high     ?? 0, Icon: AlertTriangle, bg: 'bg-orange-50', icon: 'text-orange-500' },
            { label: 'Medium',   value: overview?.medium   ?? 0, Icon: Info,         bg: 'bg-blue-50',   icon: 'text-blue-500'   },
            { label: 'Low',      value: overview?.low      ?? 0, Icon: CheckCircle,  bg: 'bg-gray-100',  icon: 'text-gray-500'   },
          ].map(({ label, value, Icon, bg, icon }) => (
            <div key={label} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
              <div className="flex justify-between items-start mb-4">
                <div className={`p-3 ${bg} rounded-2xl`}><Icon className={`h-6 w-6 ${icon}`} /></div>
                <TrendBadge value={value} neutral />
              </div>
              <p className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-1">{label}</p>
              <h3 className="text-4xl font-extrabold text-gray-900">{value}</h3>
            </div>
          ))}
        </div>
      </div>

      {/* ROW 2 — KPI strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-indigo-50 rounded-xl"><FileCheck className="h-6 w-6 text-indigo-600" /></div>
            <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-0.5">Total Scans</p>
              <p className="text-2xl font-extrabold text-gray-900">{summary?.totalScans ?? 0}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-emerald-50 rounded-xl"><ShieldCheck className="h-6 w-6 text-emerald-600" /></div>
            <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-0.5">Vulnerable Packages</p>
              <p className="text-2xl font-extrabold text-gray-900">{summary?.vulnerablePackages ?? 0}</p></div>
          </div>
        </div>
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-cyan-50 rounded-xl"><Link className="h-6 w-6 text-cyan-600" /></div>
            <div><p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-0.5">Active CVEs</p>
              <p className="text-2xl font-extrabold text-gray-900">{summary?.activeCVEs ?? 0}</p></div>
          </div>
        </div>
      </div>

      {/* ROW 3 — Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <h2 className="text-lg font-extrabold text-gray-900 mb-6">Risk Score Trend (Last 30 Days)</h2>
          {trends.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-gray-400 text-sm">No trend data yet. Run more scans.</div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }} dy={10} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }} domain={[0, 100]} />
                  <Tooltip content={<CustomTooltip />} />
                  <Line type="monotone" dataKey="score" stroke="#4f46e5" strokeWidth={4}
                    dot={{ r: 4, strokeWidth: 2, fill: '#fff', stroke: '#4f46e5' }} activeDot={{ r: 6, fill: '#4f46e5' }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100">
          <h2 className="text-lg font-extrabold text-gray-900 mb-4">Severity Distribution</h2>
          {pieData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-gray-400 text-sm">No vulnerability data yet.</div>
          ) : (
            <div className="relative">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={pieData} innerRadius={60} outerRadius={80} paddingAngle={4} dataKey="value" stroke="none">
                    {pieData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip formatter={(v: any) => [`${v} Issues`, '']} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-black text-gray-900">{totalRisks}</span>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total</span>
              </div>
            </div>
          )}
          <div className="mt-2 space-y-2">
            {pieData.map(d => (
              <div key={d.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-md" style={{ backgroundColor: d.color }} />
                  <span className="text-sm font-semibold text-gray-700">{d.name}</span>
                </div>
                <span className="text-sm font-bold text-gray-900">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ROW 4 — Recent Vulnerabilities */}
      <div className="mt-6 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gray-900">Recent Vulnerabilities</h2>
          <span className="text-xs font-semibold text-gray-400">Latest 10 CVEs across your scans</span>
        </div>

        {/* Loading */}
        {recentVulnsLoading && (
          <div className="flex items-center justify-center gap-3 py-12 text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            <span className="text-sm">Loading vulnerabilities…</span>
          </div>
        )}

        {/* Empty */}
        {!recentVulnsLoading && recentVulns.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400">
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
              <ShieldAlert className="h-8 w-8 text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-500">No vulnerabilities found yet.</p>
            <p className="text-xs text-gray-400">Run a scan to see CVE data here.</p>
          </div>
        )}

        {/* Table */}
        {!recentVulnsLoading && recentVulns.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {['CVE / OSV ID', 'Package', 'Project', 'Severity', 'Published'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentVulns.map((v: any, i: number) => {
                  const cveId = (v.aliases ?? []).find((a: string) => a.startsWith('CVE-')) ?? v.vulnId;
                  const sty   = severityStyle(v.severity);
                  return (
                    <tr key={i} className="hover:bg-gray-50/60 transition-colors">
                      {/* CVE ID */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${sty.dot}`} />
                          <span className="text-xs font-bold text-gray-800 font-mono">{cveId}</span>
                        </div>
                      </td>
                      {/* Package */}
                      <td className="px-5 py-3.5">
                        <p className="text-sm font-semibold text-gray-900">{v.package}</p>
                        <p className="text-[11px] text-gray-400 font-mono">v{v.version}</p>
                      </td>
                      {/* Project */}
                      <td className="px-5 py-3.5">
                        <p className="text-sm text-gray-600 font-medium max-w-[160px] truncate">{v.projectName}</p>
                      </td>
                      {/* Severity */}
                      <td className="px-5 py-3.5">
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${sty.badge}`}>
                          {sty.label}
                        </span>
                      </td>
                      {/* Published */}
                      <td className="px-5 py-3.5">
                        <p className="text-xs text-gray-400">
                          {v.published ? new Date(v.published).toLocaleDateString() : '—'}
                        </p>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {/* ROW 5 — Top Vulnerable Packages */}
      <div className="mt-6 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gray-900">Top Vulnerable Packages</h2>
          <span className="text-xs font-semibold text-gray-400">Most frequently affected across all scans</span>
        </div>

        {/* Loading */}
        {topPackagesLoading && (
          <div className="flex items-center justify-center gap-3 py-12 text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            <span className="text-sm">Loading packages…</span>
          </div>
        )}

        {/* Empty */}
        {!topPackagesLoading && topPackages.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400">
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
              <ShieldAlert className="h-8 w-8 text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-500">No data yet.</p>
            <p className="text-xs text-gray-400">Run scans to see your most vulnerable packages here.</p>
          </div>
        )}

        {/* List */}
        {!topPackagesLoading && topPackages.length > 0 && (
          <div className="divide-y divide-gray-100">
            {topPackages.map((pkg: any, i: number) => {
              // Max totalVulns for bar scaling
              const maxVulns = topPackages[0]?.totalVulns ?? 1;
              const barWidth = Math.max(4, Math.round((pkg.totalVulns / maxVulns) * 100));
              return (
                <div key={i} className="flex items-center gap-4 px-6 py-4 hover:bg-gray-50/60 transition-colors">
                  {/* Rank */}
                  <span className="text-sm font-extrabold text-gray-300 w-5 shrink-0 text-right">
                    {i + 1}
                  </span>

                  {/* Package info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1.5">
                      <p className="text-sm font-bold text-gray-900 truncate">{pkg.package}</p>
                      <span className="text-[10px] font-bold text-gray-500 bg-gray-100 border border-gray-200 px-1.5 py-0.5 rounded shrink-0">
                        {pkg.ecosystem ?? 'npm'}
                      </span>
                      <span className="text-[11px] text-gray-400 font-mono shrink-0">v{pkg.latestVersion}</span>
                    </div>
                    {/* Proportional bar */}
                    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-red-500 to-orange-400 transition-all"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-4 shrink-0 text-right">
                    <div>
                      <p className="text-xs font-bold text-red-600">{pkg.totalVulns}</p>
                      <p className="text-[10px] text-gray-400">vulns</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-gray-700">{pkg.occurrences}</p>
                      <p className="text-[10px] text-gray-400">scan{pkg.occurrences !== 1 ? 's' : ''}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {/* ROW 6 — Project Summary */}
      <div className="mt-6 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-gray-900">Project Summary</h2>
          <span className="text-xs font-semibold text-gray-400">Latest scan per project</span>
        </div>

        {/* Loading */}
        {projectsLoading && (
          <div className="flex items-center justify-center gap-3 py-12 text-gray-400">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
            <span className="text-sm">Loading projects…</span>
          </div>
        )}

        {/* Empty */}
        {!projectsLoading && projects.length === 0 && (
          <div className="flex flex-col items-center justify-center py-14 gap-3 text-gray-400">
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
              <FileCheck className="h-8 w-8 text-gray-300" />
            </div>
            <p className="text-sm font-semibold text-gray-500">No projects yet.</p>
            <p className="text-xs text-gray-400">Upload a dependency file and run your first scan.</p>
          </div>
        )}

        {/* Table */}
        {!projectsLoading && projects.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  {['Project', 'Last Scan', 'Risk Score', 'Vulnerable', 'Critical', 'High', 'Scans'].map(h => (
                    <th key={h} className="px-5 py-3.5 text-xs font-bold text-gray-500 uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {projects.map((p: any, i: number) => {
                  const score = p.riskScore ?? 0;
                  const ringColor =
                    score >= 75 ? 'text-green-600' :
                    score >= 50 ? 'text-yellow-600' : 'text-red-600';
                  const statusBadge =
                    score >= 75 ? 'bg-green-50 text-green-700 border-green-200' :
                    score >= 50 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                                  'bg-red-50 text-red-700 border-red-200';
                  return (
                    <tr
                      key={i}
                      onClick={() => navigate('/history')}
                      className="hover:bg-indigo-50/30 transition-colors cursor-pointer group"
                    >
                      {/* Project name */}
                      <td className="px-5 py-4">
                        <p className="text-sm font-bold text-gray-900 group-hover:text-indigo-700 transition-colors truncate max-w-[180px]">
                          {p.projectName}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {p.totalDependencies} deps
                        </p>
                      </td>

                      {/* Last scan date */}
                      <td className="px-5 py-4">
                        <p className="text-sm text-gray-600">
                          {p.latestScanDate ? new Date(p.latestScanDate).toLocaleDateString() : '—'}
                        </p>
                      </td>

                      {/* Risk score */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className={`text-sm font-extrabold ${ringColor}`}>{score}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border hidden xl:inline ${statusBadge}`}>
                            {p.securityStatus}
                          </span>
                        </div>
                      </td>

                      {/* Vulnerable packages */}
                      <td className="px-5 py-4">
                        <span className={`text-sm font-bold ${p.vulnerablePackages > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                          {p.vulnerablePackages}
                        </span>
                      </td>

                      {/* Critical */}
                      <td className="px-5 py-4">
                        {p.criticalCount > 0 ? (
                          <span className="text-sm font-bold text-red-600">{p.criticalCount}</span>
                        ) : (
                          <span className="text-sm text-gray-300">—</span>
                        )}
                      </td>

                      {/* High */}
                      <td className="px-5 py-4">
                        {p.highCount > 0 ? (
                          <span className="text-sm font-bold text-orange-500">{p.highCount}</span>
                        ) : (
                          <span className="text-sm text-gray-300">—</span>
                        )}
                      </td>

                      {/* Scan count */}
                      <td className="px-5 py-4">
                        <span className="text-sm font-semibold text-gray-600">{p.scanCount}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
