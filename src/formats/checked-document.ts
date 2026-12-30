import { readDocument } from '../core/index.ts';
import type { DecodeResult, Diagnostic } from './codec.ts';

/** Turns decoded data into a valid document, or reports everything that is wrong with it. */
export function checkedDocument(data: unknown, warnings: readonly Diagnostic[]): DecodeResult {
  const { value: document, issues } = readDocument(data);
  if (document) return { ok: true, document, diagnostics: warnings };
  const diagnostics = issues.map(({ message, nodeId }): Diagnostic => {
    const place = nodeId === undefined ? '' : ` (idea "${nodeId.slice(0, 40)}")`;
    return {
      severity: 'error',
      code: 'invalid-document',
      message: message.replace(/\.$/, `${place}.`),
    };
  });
  return { ok: false, diagnostics };
}
