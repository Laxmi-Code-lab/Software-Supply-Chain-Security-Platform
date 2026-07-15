import { v4 as uuidv4 } from 'uuid';
import { IScanResult } from '../models/ScanResult';

// ─── CycloneDX 1.5 Types (minimal) ───────────────────────────────────────────

interface CdxMetadata {
  timestamp: string;
  tools: Array<{ vendor: string; name: string; version: string }>;
  component: {
    type: string;
    'bom-ref': string;
    name: string;
    version: string;
  };
}

interface CdxComponent {
  type: string;
  'bom-ref': string;
  name: string;
  version: string;
  purl?: string;
  licenses?: Array<{ license: { id: string } }>;
  externalReferences?: Array<{ type: string; url: string }>;
}

interface CdxVulnerability {
  'bom-ref': string;
  id: string;
  source?: { name: string; url: string };
  ratings?: Array<{ score?: number; severity: string; method: string; vector?: string }>;
  description: string;
  published?: string;
  affects: Array<{ ref: string }>;
  recommendation?: string;
}

interface CdxDependency {
  ref: string;
  dependsOn: string[];
}

export interface CycloneDxBom {
  bomFormat: 'CycloneDX';
  specVersion: '1.5';
  serialNumber: string;
  version: number;
  metadata: CdxMetadata;
  components: CdxComponent[];
  vulnerabilities: CdxVulnerability[];
  dependencies: CdxDependency[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toPurl(name: string, version: string, ecosystem: string): string {
  switch (ecosystem) {
    case 'npm':   return `pkg:npm/${encodeURIComponent(name)}@${version}`;
    case 'PyPI':  return `pkg:pypi/${encodeURIComponent(name.toLowerCase())}@${version}`;
    case 'Maven': {
      // Maven artifacts often stored as groupId:artifactId — try to split
      const [group, artifact] = name.includes(':') ? name.split(':') : ['unknown', name];
      return `pkg:maven/${encodeURIComponent(group)}/${encodeURIComponent(artifact)}@${version}`;
    }
    default:      return `pkg:generic/${encodeURIComponent(name)}@${version}`;
  }
}

function cvssToRating(
  severity: string | null
): CdxVulnerability['ratings'] {
  if (!severity) return undefined;

  // Numeric score
  const numeric = parseFloat(severity);
  if (!isNaN(numeric)) {
    const sev =
      numeric >= 9.0 ? 'critical' :
      numeric >= 7.0 ? 'high' :
      numeric >= 4.0 ? 'medium' : 'low';
    return [{ score: numeric, severity: sev, method: 'CVSSv3' }];
  }

  // CVSS vector string
  if (severity.startsWith('CVSS:')) {
    const sev =
      severity.toUpperCase().includes('CRITICAL') ? 'critical' :
      severity.toUpperCase().includes('HIGH')     ? 'high' :
      severity.toUpperCase().includes('MEDIUM')   ? 'medium' : 'low';
    return [{ severity: sev, method: 'CVSSv3', vector: severity }];
  }

  return undefined;
}

// ─── Main export ──────────────────────────────────────────────────────────────

/**
 * Generates a valid CycloneDX 1.5 SBOM JSON from a stored scan.
 */
export function generateCycloneDxBom(scan: IScanResult): CycloneDxBom {
  const projectRef = `project-${String(scan._id)}`;

  // ── Metadata ───────────────────────────────────────────────────────────────
  const metadata: CdxMetadata = {
    timestamp: new Date().toISOString(),
    tools: [{ vendor: 'VulnSight', name: 'VulnSight Scanner', version: '1.0.0' }],
    component: {
      type: 'application',
      'bom-ref': projectRef,
      name: scan.projectName,
      version: '1.0.0',
    },
  };

  // ── Components ─────────────────────────────────────────────────────────────
  const bomRefMap = new Map<string, string>(); // packageName → bom-ref

  const components: CdxComponent[] = scan.results.map((pkg) => {
    const ref = `comp-${pkg.package}-${uuidv4().slice(0, 8)}`;
    bomRefMap.set(pkg.package, ref);

    return {
      type: 'library',
      'bom-ref': ref,
      name: pkg.package,
      version: pkg.version,
      purl: toPurl(pkg.package, pkg.version, pkg.ecosystem),
    };
  });

  // ── Vulnerabilities ────────────────────────────────────────────────────────
  const vulnerabilities: CdxVulnerability[] = [];

  for (const pkg of scan.results) {
    const compRef = bomRefMap.get(pkg.package);
    if (!compRef) continue;

    for (const vuln of pkg.vulnerabilities) {
      const cveId = vuln.aliases.find((a) => a.startsWith('CVE-')) ?? vuln.id;

      vulnerabilities.push({
        'bom-ref': `vuln-${vuln.id}`,
        id: cveId,
        source: {
          name: 'OSV',
          url: `https://osv.dev/vulnerability/${vuln.id}`,
        },
        ratings: cvssToRating(vuln.severity) ?? [{ severity: 'unknown', method: 'other' }],
        description: vuln.summary,
        published: vuln.published ?? undefined,
        affects: [{ ref: compRef }],
        recommendation:
          vuln.fixedVersions.length > 0
            ? `Upgrade to ${vuln.fixedVersions[0]} or later.`
            : 'No fix available. Monitor for updates.',
      });
    }
  }

  // ── Dependencies (project → all components) ────────────────────────────────
  const dependencies: CdxDependency[] = [
    {
      ref: projectRef,
      dependsOn: components.map((c) => c['bom-ref']),
    },
  ];

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    serialNumber: `urn:uuid:${uuidv4()}`,
    version: 1,
    metadata,
    components,
    vulnerabilities,
    dependencies,
  };
}
