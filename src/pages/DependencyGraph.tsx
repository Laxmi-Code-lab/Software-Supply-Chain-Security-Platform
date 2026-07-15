import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  ReactFlow,
  Controls,
  Background,
  applyNodeChanges,
  applyEdgeChanges,
  Handle,
  Position,
  MiniMap,
} from '@xyflow/react';
import type { NodeChange, EdgeChange, Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Search, X, AlertTriangle, CheckCircle2,
  Info, ChevronRight, Server, Loader2, AlertCircle,
  Package, ExternalLink, ShieldAlert,
} from 'lucide-react';
import { useScan } from '../context/ScanContext';
import { api } from '../hooks/useApi';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ApiVuln {
  id: string;
  aliases: string[];
  summary: string;
  severity: string | null;
  fixedVersions: string[];
  referenceUrl: string | null;
  published: string | null;
}

interface ApiResult {
  package: string;
  version: string;
  ecosystem: string;
  vulnerabilities: ApiVuln[];
}

interface ApiGraphNode {
  id: string;
  type: 'project' | 'dependency' | 'vulnerable';
  data: {
    label: string;
    version: string;
    severity: string;
    riskLevel: 'safe' | 'medium' | 'high' | 'critical';
    vulnerabilityCount: number;
    color: string;
  };
  position: { x: number; y: number };
}

interface ApiGraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
}

interface GraphApiResponse {
  success: boolean;
  scanId: string;
  projectName: string;
  nodes: ApiGraphNode[];
  edges: ApiGraphEdge[];
}

interface ScanApiResponse {
  success: boolean;
  scan: {
    projectName: string;
    fileName: string;
    fileType: string;
    riskScore: number;
    securityStatus: string;
    totalDependencies: number;
    vulnerablePackages: number;
    criticalCount: number;
    highCount: number;
    results: ApiResult[];
  };
}

// ─── Risk level → visual config ───────────────────────────────────────────────

type RiskLevel = 'project' | 'safe' | 'medium' | 'high' | 'critical';

const RISK_CONFIG: Record<RiskLevel, {
  bg: string; shadow: string; ring: string;
  badge: string; badgeText: string;
  panelBg: string; panelBorder: string; panelText: string;
  edgeColor: string; animated: boolean;
}> = {
  project:  {
    bg: 'bg-gradient-to-br from-indigo-500 to-indigo-700',
    shadow: 'shadow-[0_8px_24px_rgba(99,102,241,0.4)]',
    ring: 'ring-4 ring-indigo-100',
    badge: 'bg-indigo-100', badgeText: 'text-indigo-700',
    panelBg: 'bg-indigo-50', panelBorder: 'border-indigo-200', panelText: 'text-indigo-800',
    edgeColor: '#6366f1', animated: false,
  },
  safe:     {
    bg: 'bg-gradient-to-br from-blue-400 to-blue-600',
    shadow: 'shadow-[0_8px_24px_rgba(59,130,246,0.3)]',
    ring: 'ring-4 ring-blue-100',
    badge: 'bg-blue-100', badgeText: 'text-blue-700',
    panelBg: 'bg-blue-50', panelBorder: 'border-blue-200', panelText: 'text-blue-800',
    edgeColor: '#94a3b8', animated: false,
  },
  medium:   {
    bg: 'bg-gradient-to-br from-yellow-400 to-yellow-600',
    shadow: 'shadow-[0_8px_24px_rgba(234,179,8,0.35)]',
    ring: 'ring-4 ring-yellow-100',
    badge: 'bg-yellow-100', badgeText: 'text-yellow-700',
    panelBg: 'bg-yellow-50', panelBorder: 'border-yellow-200', panelText: 'text-yellow-800',
    edgeColor: '#eab308', animated: false,
  },
  high:     {
    bg: 'bg-gradient-to-br from-orange-400 to-orange-600',
    shadow: 'shadow-[0_8px_24px_rgba(249,115,22,0.35)]',
    ring: 'ring-4 ring-orange-100',
    badge: 'bg-orange-100', badgeText: 'text-orange-700',
    panelBg: 'bg-orange-50', panelBorder: 'border-orange-200', panelText: 'text-orange-800',
    edgeColor: '#f97316', animated: true,
  },
  critical: {
    bg: 'bg-gradient-to-br from-red-500 to-red-700',
    shadow: 'shadow-[0_8px_24px_rgba(239,68,68,0.4)]',
    ring: 'ring-4 ring-red-100',
    badge: 'bg-red-100', badgeText: 'text-red-700',
    panelBg: 'bg-red-50', panelBorder: 'border-red-200', panelText: 'text-red-800',
    edgeColor: '#ef4444', animated: true,
  },
};

function getRiskLevel(type: string, rl: string): RiskLevel {
  if (type === 'project') return 'project';
  const map: Record<string, RiskLevel> = {
    critical: 'critical', high: 'high', medium: 'medium', safe: 'safe',
  };
  return map[rl] ?? 'safe';
}

// ─── Custom Node component ────────────────────────────────────────────────────

const CustomNode = ({ data }: { data: any }) => {
  const rl: RiskLevel = data.riskLevel ?? 'safe';
  const cfg = RISK_CONFIG[rl];
  const isRoot = rl === 'project';

  return (
    <div className={`
      rounded-full flex flex-col items-center justify-center text-white font-bold font-sans
      border-2 border-white/20 select-none
      transition-transform duration-150 hover:scale-110 cursor-pointer
      ${isRoot ? 'w-32 h-32' : 'w-22 h-22'}
      ${cfg.bg} ${cfg.shadow} ${cfg.ring}
    `}
      style={{ width: isRoot ? 128 : 88, height: isRoot ? 128 : 88 }}
    >
      <Handle type="target" position={Position.Top}    style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />

      <span className={`text-center px-2 leading-tight drop-shadow-sm font-bold
        ${isRoot ? 'text-sm' : 'text-[11px]'}`}
        style={{ wordBreak: 'break-word', maxWidth: isRoot ? 110 : 76 }}
      >
        {data.label}
      </span>

      {!isRoot && (
        <span className="text-[9px] opacity-75 mt-0.5 font-medium">
          v{data.version || '—'}
        </span>
      )}

      {!isRoot && data.vulnerabilityCount > 0 && (
        <span className="mt-1 text-[9px] font-extrabold bg-white/20 px-1.5 py-0.5 rounded-full">
          {data.vulnerabilityCount} CVE{data.vulnerabilityCount > 1 ? 's' : ''}
        </span>
      )}
    </div>
  );
};

const nodeTypes = { custom: CustomNode };

// ─── Side Panel ───────────────────────────────────────────────────────────────

interface SidePanelProps {
  node: Node;
  scanResults: ApiResult[];
  onClose: () => void;
}

const SidePanel: React.FC<SidePanelProps> = ({ node, scanResults, onClose }) => {
  const d = node.data as any;
  const rl: RiskLevel = d.riskLevel ?? 'safe';
  const cfg = RISK_CONFIG[rl];
  const isRoot = rl === 'project';

  // Find full CVE data from scan results
  const pkgResult = scanResults.find(r => r.package === d.label);
  const vulns: ApiVuln[] = pkgResult?.vulnerabilities ?? [];

  const RiskIcon = rl === 'critical' ? ShieldAlert
    : rl === 'high' ? AlertTriangle
    : rl === 'medium' ? AlertCircle
    : CheckCircle2;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2 rounded-xl shrink-0 ${cfg.panelBg}`}>
            <Server className={`h-5 w-5 ${cfg.panelText}`} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900 truncate">{d.label}</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {isRoot ? 'Project Root' : pkgResult?.ecosystem ?? 'Package'}
            </p>
          </div>
        </div>
        <button onClick={onClose}
          className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-400 hover:text-gray-600 shrink-0 ml-2">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">

        {/* Stats row */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Version</p>
            <p className="text-sm font-extrabold text-gray-900">
              {d.version ? `v${d.version}` : '—'}
            </p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
            <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Type</p>
            <p className="text-sm font-extrabold text-gray-900">
              {isRoot ? 'Root' : 'Direct'}
            </p>
          </div>
          <div className={`rounded-xl p-3 border col-span-2 ${cfg.panelBg} ${cfg.panelBorder}`}>
            <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mb-1">Risk Level</p>
            <div className="flex items-center gap-2">
              <RiskIcon className={`h-4 w-4 ${cfg.panelText}`} />
              <span className={`text-sm font-extrabold capitalize ${cfg.panelText}`}>{rl}</span>
              {vulns.length > 0 && (
                <span className={`ml-auto text-xs font-bold px-2 py-0.5 rounded-full ${cfg.badge} ${cfg.badgeText}`}>
                  {vulns.length} CVE{vulns.length > 1 ? 's' : ''}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Safe state */}
        {vulns.length === 0 && !isRoot && (
          <div className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl p-4">
            <CheckCircle2 className="h-5 w-5 text-blue-500 shrink-0" />
            <p className="text-sm font-semibold text-blue-800">No known vulnerabilities found.</p>
          </div>
        )}

        {/* Root state */}
        {isRoot && (
          <div className="flex items-center gap-3 bg-indigo-50 border border-indigo-200 rounded-xl p-4">
            <Package className="h-5 w-5 text-indigo-500 shrink-0" />
            <p className="text-sm font-semibold text-indigo-800">This is the project root. All dependencies connect from here.</p>
          </div>
        )}

        {/* CVE list */}
        {vulns.length > 0 && (
          <div>
            <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">
              CVE Details ({vulns.length})
            </h3>
            <div className="space-y-3">
              {vulns.map((vuln, i) => {
                const cveId = vuln.aliases?.find(a => a.startsWith('CVE-')) ?? vuln.id;
                const fixVer = vuln.fixedVersions?.[0];
                return (
                  <div key={i} className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-2">
                    {/* CVE ID + CVSS */}
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-extrabold text-gray-800 font-mono">{cveId}</span>
                      {vuln.severity && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${cfg.badge} ${cfg.badgeText}`}>
                          {vuln.severity.length > 10 ? 'CVSS' : vuln.severity}
                        </span>
                      )}
                    </div>

                    {/* Summary */}
                    <p className="text-xs text-gray-600 leading-relaxed">{vuln.summary}</p>

                    {/* Fixed version */}
                    {fixVer && (
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-bold text-green-600 uppercase tracking-wider">Fix:</span>
                        <span className="text-[10px] font-bold text-green-700 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">
                          v{fixVer}
                        </span>
                      </div>
                    )}

                    {/* Reference link */}
                    {vuln.referenceUrl && (
                      <a href={vuln.referenceUrl} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[10px] text-indigo-600 hover:underline font-semibold mt-1">
                        <ExternalLink className="h-3 w-3" /> Advisory
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Fix recommendation */}
        {vulns.length > 0 && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-4 flex gap-3">
            <Info className="h-5 w-5 text-indigo-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-indigo-900">Recommended Action</p>
              <p className="text-xs text-indigo-700 mt-1 leading-relaxed">
                {rl === 'critical'
                  ? 'Upgrade immediately — critical severity risk detected.'
                  : rl === 'high'
                  ? 'Upgrade soon — high severity risk requires prompt attention.'
                  : 'Monitor this dependency and upgrade when resources allow.'}
              </p>
              {vulns[0]?.fixedVersions?.[0] && (
                <p className="text-xs font-bold text-indigo-600 mt-2">
                  Safe version: <span className="bg-white px-1.5 py-0.5 rounded border border-indigo-200">
                    v{vulns[0].fixedVersions[0]}
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

const DependencyGraph: React.FC = () => {
  const { scanId: ctxScanId } = useScan();
  const scanId = ctxScanId ?? localStorage.getItem('lastScanId');

  // Graph state
  const [nodes,        setNodes]        = useState<Node[]>([]);
  const [edges,        setEdges]        = useState<Edge[]>([]);
  const [rawNodes,     setRawNodes]     = useState<Node[]>([]);   // unfiltered
  const [rawEdges,     setRawEdges]     = useState<Edge[]>([]);
  const [scanResults,  setScanResults]  = useState<ApiResult[]>([]);
  const [projectName,  setProjectName]  = useState('');

  // UI state
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [search,       setSearch]       = useState('');
  const [filter,       setFilter]       = useState<'All' | 'Safe' | 'Medium' | 'High' | 'Critical'>('All');
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  // Stats
  const stats = useMemo(() => ({
    total:    rawNodes.filter(n => (n.data as any).riskLevel !== 'project').length,
    safe:     rawNodes.filter(n => (n.data as any).riskLevel === 'safe').length,
    medium:   rawNodes.filter(n => (n.data as any).riskLevel === 'medium').length,
    high:     rawNodes.filter(n => (n.data as any).riskLevel === 'high').length,
    critical: rawNodes.filter(n => (n.data as any).riskLevel === 'critical').length,
  }), [rawNodes]);

  // ── Fetch graph + scan data on mount ────────────────────────────────────────
  useEffect(() => {
    if (!scanId) return;
    setLoading(true);
    setError('');
    setSelectedNode(null);

    Promise.all([
      api.get<GraphApiResponse>(`/api/scans/${scanId}/graph`),
      api.get<ScanApiResponse>(`/api/scans/${scanId}`),
    ])
      .then(([graphData, scanData]) => {
        setProjectName(graphData.projectName ?? '');
        setScanResults(scanData.scan?.results ?? []);

        // Build vulnMap for attaching full CVE details to node data
        const vulnMap = new Map<string, ApiResult>();
        (scanData.scan?.results ?? []).forEach(r => vulnMap.set(r.package, r));

        // Convert API nodes → ReactFlow nodes
        const rfNodes: Node[] = (graphData.nodes ?? []).map((n: ApiGraphNode) => {
          const rl = getRiskLevel(n.type, n.data.riskLevel);
          const pkgResult = vulnMap.get(n.data.label);
          return {
            id: n.id,
            type: 'custom',
            position: n.position,
            data: {
              label:             n.data.label,
              version:           n.data.version,
              riskLevel:         rl,
              severity:          n.data.severity,
              vulnerabilityCount:n.data.vulnerabilityCount,
              color:             n.data.color,
              // Embed full vuln list for side panel
              vulns:             pkgResult?.vulnerabilities ?? [],
            },
          };
        });

        // Convert API edges → ReactFlow edges
        const rfEdges: Edge[] = (graphData.edges ?? []).map((e: ApiGraphEdge) => {
          const targetNode = graphData.nodes.find(n => n.id === e.target);
          const rl = getRiskLevel(targetNode?.type ?? 'dependency', targetNode?.data?.riskLevel ?? 'safe');
          const cfg = RISK_CONFIG[rl];
          return {
            id: e.id,
            source: e.source,
            target: e.target,
            type: 'smoothstep',
            animated: cfg.animated,
            style: {
              stroke: cfg.edgeColor,
              strokeWidth: rl === 'critical' ? 2.5 : rl === 'high' ? 2 : 1.5,
              strokeDasharray: rl === 'critical' ? '6 3' : undefined,
            },
          };
        });

        setRawNodes(rfNodes);
        setRawEdges(rfEdges);
        setNodes(rfNodes);
        setEdges(rfEdges);
      })
      .catch(e => setError(e.message ?? 'Failed to load graph.'))
      .finally(() => setLoading(false));
  }, [scanId]);

  // ── Search + filter ──────────────────────────────────────────────────────────
  useEffect(() => {
    let filtered = rawNodes;
    if (filter !== 'All') {
      filtered = filtered.filter(n =>
        (n.data as any).riskLevel === filter.toLowerCase() ||
        (n.data as any).riskLevel === 'project'  // always keep root
      );
    }
    if (search.trim()) {
      filtered = filtered.filter(n =>
        (n.data.label as string).toLowerCase().includes(search.toLowerCase()) ||
        (n.data as any).riskLevel === 'project'
      );
    }
    setNodes(filtered);
    // Keep edges only where both endpoints are visible
    const visibleIds = new Set(filtered.map(n => n.id));
    setEdges(rawEdges.filter(e => visibleIds.has(e.source) && visibleIds.has(e.target)));
  }, [search, filter, rawNodes, rawEdges]);

  const onNodesChange = useCallback((c: NodeChange[]) => setNodes(n => applyNodeChanges(c, n)), []);
  const onEdgesChange = useCallback((c: EdgeChange[]) => setEdges(e => applyEdgeChanges(c, e)), []);
  const onNodeClick   = useCallback((_: React.MouseEvent, node: Node) => setSelectedNode(node), []);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="relative w-full h-[calc(100vh-69px-32px)] bg-gray-50 -m-4 md:-m-6 lg:-m-8 overflow-hidden font-sans flex border-t border-gray-200">

      {/* ── Top control bar ──────────────────────────────────────────────── */}
      <div className="absolute top-4 left-4 right-4 flex flex-wrap items-start justify-between gap-3 z-10 pointer-events-none">

        {/* Search + Filter */}
        <div className="flex gap-2 pointer-events-auto">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400 pointer-events-none" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search packages…"
              className="pl-9 pr-4 py-2 text-sm rounded-xl border border-gray-200 shadow-sm bg-white w-52
                focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 transition-all"
            />
          </div>
          <div className="relative">
            <select
              value={filter}
              onChange={e => setFilter(e.target.value as any)}
              className="pl-3 pr-8 py-2 text-sm rounded-xl border border-gray-200 shadow-sm bg-white appearance-none
                focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:border-indigo-400 cursor-pointer transition-all"
            >
              {['All','Critical','High','Medium','Safe'].map(v => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <ChevronRight className="absolute right-2 top-2.5 h-4 w-4 text-gray-400 pointer-events-none rotate-90" />
          </div>
        </div>

        {/* Legend */}
        {!loading && !error && rawNodes.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-white border border-gray-100 shadow-sm rounded-xl px-4 py-2 pointer-events-auto">
            {projectName && (
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500" />
                <span className="text-xs font-semibold text-gray-600">{projectName}</span>
              </div>
            )}
            {[
              { label: `Safe (${stats.safe})`,          color: 'bg-blue-500'   },
              { label: `Medium (${stats.medium})`,      color: 'bg-yellow-500' },
              { label: `High (${stats.high})`,          color: 'bg-orange-500' },
              { label: `Critical (${stats.critical})`,  color: 'bg-red-500'    },
            ].map(l => (
              <div key={l.label} className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${l.color}`} />
                <span className="text-xs font-semibold text-gray-600">{l.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── States: no scan / loading / error / empty ────────────────────── */}
      {!scanId && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-400">
          <div className="p-5 bg-gray-100 rounded-3xl">
            <Package className="h-12 w-12 text-gray-300" />
          </div>
          <div className="text-center">
            <p className="text-base font-bold text-gray-600">No scan selected</p>
            <p className="text-sm text-gray-400 mt-1">Upload and analyse a dependency file first.</p>
          </div>
        </div>
      )}

      {scanId && loading && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-400">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-400" />
          <p className="text-sm font-semibold text-gray-500">Building dependency graph…</p>
        </div>
      )}

      {scanId && !loading && error && (
        <div className="flex-1 flex items-center justify-center p-8">
          <div className="bg-red-50 border border-red-200 rounded-2xl p-6 flex items-start gap-4 max-w-lg">
            <AlertCircle className="h-6 w-6 text-red-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-red-800">Failed to load graph</p>
              <p className="text-xs text-red-600 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {scanId && !loading && !error && rawNodes.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-gray-400">
          <div className="p-5 bg-green-50 rounded-3xl border border-green-200">
            <CheckCircle2 className="h-12 w-12 text-green-400" />
          </div>
          <div className="text-center">
            <p className="text-base font-bold text-gray-600">No dependencies found</p>
            <p className="text-sm text-gray-400 mt-1">This scan returned no packages to display.</p>
          </div>
        </div>
      )}

      {/* ── React Flow canvas ────────────────────────────────────────────── */}
      {scanId && !loading && !error && rawNodes.length > 0 && (
        <div className="flex-1 w-full h-full">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={onNodeClick}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.25 }}
            className="bg-gray-50/50"
          >
            <Background color="#e2e8f0" gap={24} size={1} />
            <Controls
              className="!bottom-6 !left-4 shadow-lg rounded-xl overflow-hidden bg-white
                [&>button]:!border-gray-100 [&>button]:!bg-white [&>button]:hover:!bg-gray-50"
            />
            <MiniMap
              nodeColor={(n) => {
                const rl: RiskLevel = (n.data as any).riskLevel ?? 'safe';
                return RISK_CONFIG[rl].edgeColor;
              }}
              className="!bottom-6 !right-4 rounded-xl overflow-hidden shadow-lg border border-gray-200"
              maskColor="rgba(248,250,252,0.7)"
            />
          </ReactFlow>
        </div>
      )}

      {/* ── Side Panel ───────────────────────────────────────────────────── */}
      <div className={`
        absolute top-0 right-0 h-full w-96 bg-white
        shadow-[-8px_0_32px_rgba(0,0,0,0.06)] border-l border-gray-100
        transform transition-transform duration-300 ease-in-out z-20
        ${selectedNode ? 'translate-x-0' : 'translate-x-full'}
      `}>
        {selectedNode && (
          <SidePanel
            node={selectedNode}
            scanResults={scanResults}
            onClose={() => setSelectedNode(null)}
          />
        )}
      </div>
    </div>
  );
};

export default DependencyGraph;
