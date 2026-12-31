import type { DocumentSnapshot, IdGenerator } from '../core/index.ts';

export type DiagnosticCode =
  // Errors
  | 'invalid-syntax'
  | 'unsupported-version'
  | 'invalid-document'
  | 'too-deep'
  // Warnings about reading
  | 'no-title'
  | 'several-titles'
  | 'formatting-removed'
  | 'links-as-text'
  | 'numbers-removed'
  | 'kept-as-source'
  | 'moved-to-notes'
  | 'separator-removed'
  | 'references-lost'
  // Warnings about writing
  | 'metadata-lost'
  | 'presentation-lost';

/** Something the user should know about a conversion. */
export interface Diagnostic {
  /** After an error there is no result. After a warning the result differs from the source. */
  readonly severity: 'error' | 'warning';
  readonly code: DiagnosticCode;
  readonly message: string;
  /** First line of the source that it applies to, counted from 1. */
  readonly line?: number;
}

export type DecodeResult =
  | {
      readonly ok: true;
      readonly document: DocumentSnapshot;
      readonly diagnostics: readonly Diagnostic[];
    }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

export type EncodeResult =
  | { readonly ok: true; readonly text: string; readonly diagnostics: readonly Diagnostic[] }
  | { readonly ok: false; readonly diagnostics: readonly Diagnostic[] };

export interface DecodeOptions {
  /** Title for a source that has none, for example the name of its file. */
  readonly fallbackTitle?: string;
  /** Creates the IDs that the source does not have. */
  readonly createId?: IdGenerator;
}

/** Converts between a document and a text format. Both directions leave their input unchanged. */
export interface DocumentCodec {
  /** Reads untrusted text. The resulting document is valid and within the default limits. */
  decode(source: string, options?: DecodeOptions): DecodeResult;
  encode(document: DocumentSnapshot): EncodeResult;
}

export function failure(
  code: DiagnosticCode,
  message: string,
): {
  readonly ok: false;
  readonly diagnostics: readonly Diagnostic[];
} {
  return { ok: false, diagnostics: [{ severity: 'error', code, message }] };
}

/** Editors on Windows may start a file with this invisible mark. */
export function withoutByteOrderMark(source: string): string {
  return source.startsWith('\uFEFF') ? source.slice(1) : source;
}
