import { ParsedDependency } from './types';

/**
 * Parses a requirements.txt file content and extracts PyPI dependencies.
 *
 * Supported formats:
 *   django==4.2.0
 *   requests>=2.31.0
 *   flask~=2.3.0
 *   numpy!=1.24.0,>=1.23.0   → takes the first version token
 *
 * Ignored lines:
 *   - Comments (#)
 *   - Blank lines
 *   - Options/flags (-r, --index-url, etc.)
 *   - VCS / URL references (git+, http:, https:)
 *   - Editable installs (-e)
 */
export function parseRequirementsTxt(content: string): ParsedDependency[] {
  const lines = content.split(/\r?\n/);
  const result: ParsedDependency[] = [];

  for (const raw of lines) {
    const line = raw.trim();

    // Skip blank lines, comments, flags, VCS/URL deps, editable installs
    if (
      !line ||
      line.startsWith('#') ||
      line.startsWith('-') ||
      line.startsWith('git+') ||
      line.startsWith('http:') ||
      line.startsWith('https://')
    ) {
      continue;
    }

    // Strip inline comments
    const withoutComment = line.split('#')[0].trim();
    if (!withoutComment) continue;

    // Match: packageName[extras]<operator>version[,...]
    // The operator group covers ==, >=, <=, ~=, !=, >
    const match = withoutComment.match(
      /^([A-Za-z0-9_\-\.]+)(?:\[.*?\])?(?:[><=!~]+([^\s,;]+))?/
    );

    if (!match) continue;

    const name = match[1];
    // Take the first version specifier value, strip the operator
    const versionRaw = match[2] ?? '';
    const version = versionRaw.replace(/^[><=!~]+/, '').split(',')[0].trim();

    result.push({
      name,
      version: version || 'unspecified',
      ecosystem: 'PyPI',
    });
  }

  return result;
}
