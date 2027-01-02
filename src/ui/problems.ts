import type { Diagnostic } from '../formats/index.ts';

const MAX_SHOWN_PROBLEMS = 5;

/** What went wrong with a file, for the user. Empty when there is nothing to tell. */
export function describeProblems(summary: string, diagnostics: readonly Diagnostic[]): string {
  if (diagnostics.length === 0) return '';
  const lines = diagnostics
    .slice(0, MAX_SHOWN_PROBLEMS)
    .map(({ message, line }) => (line === undefined ? message : `Line ${line}: ${message}`));
  const more = diagnostics.length - lines.length;
  if (more > 0) lines.push(`${more} more problems.`);
  return [summary, ...lines].join('\n');
}
