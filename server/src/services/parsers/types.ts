/**
 * Unified shape for a single parsed dependency entry.
 * Produced by all three parsers (npm, PyPI, Maven).
 */
export interface ParsedDependency {
  /** Package / artifact name */
  name: string;
  /** Cleaned version string (range prefixes stripped) */
  version: string;
  /** Registry ecosystem */
  ecosystem: 'npm' | 'PyPI' | 'Maven';
}
