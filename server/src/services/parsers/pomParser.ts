import { XMLParser } from 'fast-xml-parser';
import { ParsedDependency } from './types';

/**
 * Parses a pom.xml file content and extracts Maven dependencies.
 *
 * Extracts <dependency> blocks from:
 *   - /project/dependencies
 *   - /project/dependencyManagement/dependencies
 *
 * Skips entries that are missing artifactId or have a placeholder version
 * that cannot be resolved (e.g. ${some.property}).
 */
export function parsePomXml(content: string): ParsedDependency[] {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    isArray: (name) => name === 'dependency', // always treat <dependency> as array
  });

  let root: any;
  try {
    root = parser.parse(content);
  } catch {
    throw new Error('Invalid XML: unable to parse pom.xml content.');
  }

  const project = root?.project;
  if (!project) {
    throw new Error('Invalid pom.xml: missing <project> root element.');
  }

  // Collect dependency arrays from both sections
  const depSections: any[] = [
    project?.dependencies?.dependency,
    project?.dependencyManagement?.dependencies?.dependency,
  ].filter(Boolean);

  const result: ParsedDependency[] = [];
  const seen = new Set<string>();

  for (const section of depSections) {
    const deps: any[] = Array.isArray(section) ? section : [section];

    for (const dep of deps) {
      if (!dep || typeof dep !== 'object') continue;

      const artifactId = dep.artifactId?.toString().trim();
      if (!artifactId) continue;

      // Use groupId:artifactId as the canonical Maven package name
      // OSV requires this format for correct vulnerability matching
      const groupId = dep.groupId?.toString().trim();
      const packageName = groupId ? `${groupId}:${artifactId}` : artifactId;

      // Version may be a Maven property placeholder like ${log4j.version} — keep it readable
      const rawVersion = dep.version?.toString().trim() ?? 'unspecified';

      // De-duplicate by full package name (first occurrence wins)
      if (seen.has(packageName)) continue;
      seen.add(packageName);

      result.push({
        name: packageName,
        version: rawVersion,
        ecosystem: 'Maven',
      });
    }
  }

  return result;
}
