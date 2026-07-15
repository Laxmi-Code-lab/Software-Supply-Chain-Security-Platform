import axios from 'axios';
import { ParsedDependency } from './parsers/types';

// ─── OSV API Types ────────────────────────────────────────────────────────────

/** A single query item in the OSV batch request */
interface OsvQuery {
  package: {
    name: string;
    ecosystem: string;
  };
  version: string;
}

/** OSV batch request body */
interface OsvBatchRequest {
  queries: OsvQuery[];
}

/** A single vulnerability entry returned by OSV */
export interface OsvVulnerability {
  id: string;
  aliases?: string[];
  summary?: string;
  details?: string;
  severity?: Array<{
    type: string;
    score: string;
  }>;
  affected?: Array<{
    package: { name: string; ecosystem: string };
    ranges?: Array<{
      type: string;
      events: Array<{ introduced?: string; fixed?: string }>;
    }>;
    versions?: string[];
    ecosystem_specific?: { severity?: string };
    database_specific?: { severity?: string; cvss?: string };
  }>;
  database_specific?: { severity?: string; cvss_score?: number };
  references?: Array<{ type: string; url: string }>;
  published?: string;
  modified?: string;
}

/** OSV response per queried package */
interface OsvQueryResult {
  vulns?: OsvVulnerability[];
}

/** Full OSV batch response */
interface OsvBatchResponse {
  results: OsvQueryResult[];
}

// ─── Public Output Types ──────────────────────────────────────────────────────

/** Slim vulnerability shape returned to the API consumer */
export interface VulnerabilitySummary {
  id: string;
  aliases: string[];
  summary: string;
  severity: string | null;
  fixedVersions: string[];
  referenceUrl: string | null;
  published: string | null;
}

/** Per-package scan result */
export interface PackageScanResult {
  package: string;
  version: string;
  ecosystem: string;
  vulnerabilities: VulnerabilitySummary[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const OSV_BATCH_URL  = 'https://api.osv.dev/v1/querybatch';
const OSV_VULN_URL   = 'https://api.osv.dev/v1/vulns';   // GET /vulns/{id}

/**
 * OSV batch endpoint strips severity, affected, summary from responses.
 * We must fetch each vuln individually to get the full details.
 * Cap parallel detail fetches to avoid rate limiting.
 */
const OSV_BATCH_SIZE         = 200;
const OSV_DETAIL_CONCURRENCY = 10;   // fetch 10 vuln details at a time
const OSV_TIMEOUT_MS         = 20_000;

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Extracts the best available CVSS score string from an OSV vulnerability.
 *
 * OSV responses vary widely — severity can live in several places:
 *  1. vuln.severity[]           — CVSS_V3 / CVSS_V2 vector strings (preferred)
 *  2. affected[].database_specific.severity  — e.g. "HIGH", "CRITICAL"
 *  3. affected[].ecosystem_specific.severity — same
 *  4. vuln.database_specific.severity        — top-level fallback
 *
 * Returns null only when no severity information exists at all.
 */
function extractSeverity(vuln: OsvVulnerability): string | null {
  // 1. Prefer explicit CVSS vector from severity array
  if (vuln.severity && vuln.severity.length > 0) {
    const cvss3 = vuln.severity.find((s) => s.type === 'CVSS_V3');
    const best  = cvss3 ?? vuln.severity[0];
    if (best?.score) return best.score;
  }

  // 2. Check affected[].database_specific.severity (common in npm/GitHub advisories)
  for (const aff of vuln.affected ?? []) {
    const dbSev = aff.database_specific?.severity;
    if (dbSev) return dbSev;
    const ecoSev = aff.ecosystem_specific?.severity;
    if (ecoSev) return ecoSev;
  }

  // 3. Top-level database_specific
  const topSev = vuln.database_specific?.severity;
  if (topSev) return topSev;

  return null;
}

/**
 * Extracts all "fixed" version strings from an OSV vulnerability's affected ranges.
 */
function extractFixedVersions(vuln: OsvVulnerability): string[] {
  const fixed = new Set<string>();
  for (const affected of vuln.affected ?? []) {
    for (const range of affected.ranges ?? []) {
      for (const event of range.events ?? []) {
        if (event.fixed) fixed.add(event.fixed);
      }
    }
  }
  return [...fixed];
}

/**
 * Returns the first advisory/web reference URL or null.
 */
function extractReferenceUrl(vuln: OsvVulnerability): string | null {
  const ref = (vuln.references ?? []).find(
    (r) => r.type === 'ADVISORY' || r.type === 'WEB'
  );
  return ref?.url ?? null;
}

/**
 * Maps a raw OsvVulnerability to the slim VulnerabilitySummary shape.
 */
function toVulnerabilitySummary(vuln: OsvVulnerability): VulnerabilitySummary {
  return {
    id: vuln.id,
    aliases: vuln.aliases ?? [],
    summary: vuln.summary ?? vuln.details?.slice(0, 200) ?? 'No summary available.',
    severity: extractSeverity(vuln),
    fixedVersions: extractFixedVersions(vuln),
    referenceUrl: extractReferenceUrl(vuln),
    published: vuln.published ?? null,
  };
}

/**
 * Splits an array into chunks of `size`.
 */
function chunk<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

/**
 * Fetches full vulnerability details from GET /api.osv.dev/v1/vulns/{id}.
 * The batch endpoint strips severity/affected/summary — this restores them.
 * Returns null on failure so a single bad vuln doesn't abort the whole scan.
 */
async function fetchVulnDetails(id: string): Promise<OsvVulnerability | null> {
  try {
    const res = await axios.get<OsvVulnerability>(`${OSV_VULN_URL}/${id}`, {
      timeout: OSV_TIMEOUT_MS,
    });
    return res.data;
  } catch {
    return null;  // gracefully skip unreachable vulns
  }
}

/**
 * Runs `fn` over `items` with at most `concurrency` items in flight at once.
 */
async function pLimit<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(fn));
    results.push(...batchResults);
  }
  return results;
}

// ─── Main Export ─────────────────────────────────────────────────────────────

/**
 * Queries the OSV.dev batch API for all provided dependencies.
 *
 * Handles large dependency lists by splitting them into batches.
 * Only returns packages that have at least one vulnerability.
 *
 * @param dependencies  - Parsed dependency list from the parser engine
 * @returns             - Array of PackageScanResult (vulnerable packages only)
 * @throws              - Descriptive Error if the OSV API is unreachable
 */
export async function scanWithOSV(
  dependencies: ParsedDependency[]
): Promise<PackageScanResult[]> {
  if (dependencies.length === 0) return [];

  // ── PASS 1: batch query to discover which packages have vulnerabilities ──
  const queries: OsvQuery[] = dependencies.map((dep) => ({
    package: { name: dep.name, ecosystem: dep.ecosystem },
    version: dep.version,
  }));

  let allResults: OsvQueryResult[];

  try {
    const batches = chunk(queries, OSV_BATCH_SIZE);
    const batchResponses = await Promise.all(
      batches.map((batchQueries) =>
        axios.post<OsvBatchResponse>(
          OSV_BATCH_URL,
          { queries: batchQueries } as OsvBatchRequest,
          { timeout: OSV_TIMEOUT_MS, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );
    allResults = batchResponses.flatMap((res) => res.data.results ?? []);
  } catch (err) {
    const isAxiosErr = (e: unknown): e is {
      code?: string;
      response?: { status: number; statusText: string };
      request?: unknown;
      message: string;
    } => typeof e === 'object' && e !== null && 'isAxiosError' in e && (e as any).isAxiosError === true;

    if (isAxiosErr(err)) {
      if (err.code === 'ECONNABORTED') throw new Error('OSV API request timed out. Please try again.');
      if (err.response)  throw new Error(`OSV API returned an error: ${err.response.status} ${err.response.statusText}`);
      if (err.request)   throw new Error('Unable to reach OSV API. Check your network connection and try again.');
    }
    const message = err instanceof Error ? err.message : 'Unknown error';
    throw new Error(`Unexpected error while contacting OSV API: ${message}`);
  }

  // ── PASS 2: for each vulnerable package, fetch full vuln details ──────────
  // The batch endpoint strips severity/summary/affected — we need /vulns/{id}
  const packageResults: PackageScanResult[] = [];

  for (let i = 0; i < dependencies.length; i++) {
    const dep = dependencies[i];
    const stubVulns = allResults[i]?.vulns ?? [];
    if (stubVulns.length === 0) continue;

    // Collect all unique vuln IDs for this package
    const vulnIds = [...new Set(stubVulns.map((v) => v.id))];

    // Fetch full details with concurrency limit to avoid rate-limiting
    const fullVulns = await pLimit(vulnIds, OSV_DETAIL_CONCURRENCY, fetchVulnDetails);

    // Filter out nulls (fetch failed) and map to summary shape
    const vulnerabilities = fullVulns
      .filter((v): v is OsvVulnerability => v !== null)
      .map(toVulnerabilitySummary);

    if (vulnerabilities.length === 0) continue;

    packageResults.push({
      package:         dep.name,
      version:         dep.version,
      ecosystem:       dep.ecosystem,
      vulnerabilities,
    });
  }

  return packageResults;
}
