import { ParsedDependency } from './types';

/**
 * Strips semver range prefixes (^, ~, >=, etc.) and returns a clean version string.
 * e.g. "^4.17.20" → "4.17.20", ">=1.0.0 <2.0.0" → "1.0.0"
 */
function cleanVersion(raw: string): string {
  // Handle "latest", "*", "" — return as-is so callers can decide
  if (!raw || raw === '*' || raw === 'latest') return raw;

  // Strip leading range characters and whitespace, take the first token
  const cleaned = raw.replace(/^[\^~>=<v\s]+/, '').split(/\s+/)[0];
  return cleaned || raw;
}

/**
 * Parses a package.json file content and extracts npm dependencies.
 *
 * Merges `dependencies` and `devDependencies`.
 * Skips entries whose version cannot be meaningfully extracted
 * (e.g. file:, git+, http: references).
 */
export function parsePackageJson(content: string): ParsedDependency[] {
  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error('Invalid JSON: unable to parse package.json content.');
  }

  const deps: Record<string, string> = {
    ...(parsed.dependencies as Record<string, string> | undefined),
    ...(parsed.devDependencies as Record<string, string> | undefined),
  };

  const NON_REGISTRY_PREFIXES = ['file:', 'git+', 'git://', 'github:', 'http:', 'https:', 'link:'];

  const result: ParsedDependency[] = [];

  for (const [name, rawVersion] of Object.entries(deps)) {
    if (typeof rawVersion !== 'string') continue;

    // Skip non-registry references
    if (NON_REGISTRY_PREFIXES.some((prefix) => rawVersion.startsWith(prefix))) continue;

    const version = cleanVersion(rawVersion);

    result.push({
      name,
      version,
      ecosystem: 'npm',
    });
  }

  return result;
}
