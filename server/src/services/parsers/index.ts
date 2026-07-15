import path from 'path';
import { ParsedDependency } from './types';
import { parsePackageJson } from './packageJsonParser';
import { parseRequirementsTxt } from './requirementsParser';
import { parsePomXml } from './pomParser';

export type SupportedManifest = 'package.json' | 'requirements.txt' | 'pom.xml';

/**
 * Detects manifest type from a stored filename.
 * Stored filenames have the format: {timestamp}-{originalname}
 * e.g. "1719300000-package.json"
 */
export function detectManifestType(filename: string): SupportedManifest {
  const base = path.basename(filename).toLowerCase();

  if (base.endsWith('package.json')) return 'package.json';
  if (base.endsWith('requirements.txt')) return 'requirements.txt';
  if (base.endsWith('pom.xml')) return 'pom.xml';

  throw new Error(
    `Unsupported file type: "${filename}". Supported files: package.json, requirements.txt, pom.xml`
  );
}

/**
 * Parses the content of a dependency manifest file.
 *
 * @param filename  - The stored filename (used for type detection)
 * @param content   - Raw file content as a string
 * @returns         - Array of unified ParsedDependency objects
 */
export function parseManifest(filename: string, content: string): ParsedDependency[] {
  const type = detectManifestType(filename);

  switch (type) {
    case 'package.json':
      return parsePackageJson(content);
    case 'requirements.txt':
      return parseRequirementsTxt(content);
    case 'pom.xml':
      return parsePomXml(content);
  }
}

export { ParsedDependency };
