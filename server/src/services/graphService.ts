import { IPackageScanResult } from '../models/ScanResult';
import { classifySeverity } from './severityClassifier';
import { GraphData, GraphNode, GraphEdge, NodeRiskLevel } from '../types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const COLOR_MAP: Record<NodeRiskLevel, string> = {
  safe:     '#10b981', // emerald-500
  medium:   '#f59e0b', // amber-500
  high:     '#f97316', // orange-500
  critical: '#ef4444', // red-500
};

function severityToRiskLevel(severity: string | null): NodeRiskLevel {
  const level = classifySeverity(severity);
  switch (level) {
    case 'CRITICAL': return 'critical';
    case 'HIGH':     return 'high';
    case 'MEDIUM':   return 'medium';
    default:         return 'safe';
  }
}

/**
 * Determines the worst risk level across all vulnerabilities in a package.
 */
function worstRiskLevel(pkg: IPackageScanResult): NodeRiskLevel {
  const order: NodeRiskLevel[] = ['critical', 'high', 'medium', 'safe'];
  let worst: NodeRiskLevel = 'safe';

  for (const vuln of pkg.vulnerabilities) {
    const rl = severityToRiskLevel(vuln.severity);
    if (order.indexOf(rl) < order.indexOf(worst)) worst = rl;
  }

  return worst;
}

/**
 * Lays out nodes in concentric rings around the project root.
 * Ring 0 = project node at centre.
 * Ring 1 = all dependency nodes arranged in a circle.
 */
function computePosition(index: number, total: number): { x: number; y: number } {
  if (total === 0) return { x: 0, y: 0 };

  const RADIUS = Math.max(200, total * 35);
  const angle = (2 * Math.PI * index) / total - Math.PI / 2;

  return {
    x: Math.round(RADIUS * Math.cos(angle)),
    y: Math.round(RADIUS * Math.sin(angle)),
  };
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Builds a React Flow–compatible graph from scan results.
 *
 * Structure:
 *   - One central "project" node
 *   - One node per dependency (safe = green, medium = amber,
 *     high = orange, critical = red)
 *   - One directed edge from project → each dependency
 */
export function buildDependencyGraph(
  projectName: string,
  allDependencies: Array<{ name: string; version: string; ecosystem: string }>,
  vulnerableResults: IPackageScanResult[]
): GraphData {
  const vulnMap = new Map<string, IPackageScanResult>(
    vulnerableResults.map((r) => [r.package, r])
  );

  // ── Project root node ──────────────────────────────────────────────────────
  const rootNode: GraphNode = {
    id: 'project-root',
    type: 'project',
    data: {
      label: projectName,
      version: '',
      severity: 'NONE',
      riskLevel: 'safe',
      vulnerabilityCount: 0,
      color: '#6366f1', // indigo-500
    },
    position: { x: 0, y: 0 },
  };

  const nodes: GraphNode[] = [rootNode];
  const edges: GraphEdge[] = [];

  // ── Dependency nodes ───────────────────────────────────────────────────────
  allDependencies.forEach((dep, index) => {
    const vulnPkg = vulnMap.get(dep.name);
    const isVulnerable = !!vulnPkg;
    const riskLevel = isVulnerable ? worstRiskLevel(vulnPkg) : 'safe';
    const vulnCount = vulnPkg?.vulnerabilities.length ?? 0;

    const nodeId = `dep-${dep.name}-${index}`;

    const position = computePosition(index, allDependencies.length);

    const node: GraphNode = {
      id: nodeId,
      type: isVulnerable ? 'vulnerable' : 'dependency',
      data: {
        label: dep.name,
        version: dep.version,
        severity: isVulnerable
          ? (vulnPkg.vulnerabilities[0]?.severity ?? 'UNKNOWN')
          : 'NONE',
        riskLevel,
        vulnerabilityCount: vulnCount,
        color: COLOR_MAP[riskLevel],
      },
      position,
    };

    nodes.push(node);

    edges.push({
      id: `edge-root-${nodeId}`,
      source: 'project-root',
      target: nodeId,
      type: 'smoothstep',
    });
  });

  return { nodes, edges };
}
