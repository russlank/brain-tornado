import type { DocumentSnapshot, NodeId } from '../../core/index.ts';
import { failure, type Diagnostic, type DiagnosticCode, type EncodeResult } from '../codec.ts';
import { anchorNamesOf, writeAnchor, writeReferences } from './references.ts';
import { writeHeadingTitle, writeItemTitle } from './title-text.ts';

/** Each level adds indentation to all lines below it, so the size would grow without limit. */
const MAX_DEPTH = 1000;

/**
 * The root becomes the heading, and all other ideas a nested list. Notes become block quotes.
 * References get a section of their own.
 */
export function encodeMarkdown(document: DocumentSnapshot): EncodeResult {
  const root = document.get(document.rootId);
  const names = anchorNamesOf(document);
  const anchorOf = (id: NodeId) => writeAnchor(names.get(id));
  const heading = anchorOf(document.rootId) + writeHeadingTitle(root?.title ?? '');
  const lines = [`# ${heading}`.trimEnd()];
  if (root?.notes !== undefined) lines.push('', ...quote(root.notes, ''));
  if (root?.children.length) lines.push('');

  const depths = new Map<NodeId, number>([[document.rootId, -1]]);
  for (const id of document.descendantsOf(document.rootId)) {
    const node = document.get(id);
    const depth = (depths.get(document.parentOf(id) as NodeId) as number) + 1;
    depths.set(id, depth);
    if (depth >= MAX_DEPTH) {
      return failure('too-deep', `Markdown export supports at most ${MAX_DEPTH} levels.`);
    }
    // Content of a list item is indented to the start of its text.
    const indentation = '  '.repeat(depth + 1);
    const title = writeItemTitle(node?.title ?? '', indentation, anchorOf(id));
    // Directly below text, a lone list mark would turn that text into a heading.
    if (title === '' && !/^ *-?$/.test(lines.at(-1) ?? '')) lines.push('');
    lines.push(`${'  '.repeat(depth)}- ${title}`.trimEnd());
    if (node?.notes !== undefined) lines.push(...quote(node.notes, indentation));
  }
  lines.push(...writeReferences(document, names));
  return { ok: true, text: `${lines.join('\n')}\n`, diagnostics: lossesOf(document) };
}

function quote(notes: string, indentation: string): string[] {
  return notes
    .split(/\r\n?|\n/)
    .map((line) => (line === '' ? `${indentation}>` : `${indentation}> ${line}`));
}

function lossesOf(document: DocumentSnapshot): Diagnostic[] {
  const warnings: Diagnostic[] = [];
  const warn = (code: DiagnosticCode, message: string) =>
    warnings.push({ severity: 'warning', code, message });
  let withMetadata = 0;
  for (const { metadata } of document.nodes()) if (metadata) withMetadata += 1;
  if (withMetadata > 0) {
    warn('metadata-lost', `Markdown cannot hold the additional data of ${withMetadata} ideas.`);
  }
  if (document.presentation) {
    warn('presentation-lost', 'Markdown cannot hold the appearance settings.');
  }
  return warnings;
}
