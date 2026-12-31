import { createRandomId, type IdeaNode, type NodeId } from '../../core/index.ts';
import { checkedDocument } from '../checked-document.ts';
import {
  failure,
  withoutByteOrderMark,
  type DecodeOptions,
  type DecodeResult,
  type Diagnostic,
  type DiagnosticCode,
} from '../codec.ts';
import { OutlineReader, type Idea, type Outline } from './outline-reader.ts';
import { isStackOverflow, parseBlocks } from './parser.ts';
import { splitReferences, type NamedReference } from './references.ts';

const WARNINGS: Partial<Record<DiagnosticCode, string>> = {
  'no-title': 'There is no top-level heading. The first idea got another title.',
  'several-titles': 'There are several top-level headings. The first one contains the others.',
  'formatting-removed': 'Titles and labels are plain text. Their formatting was removed.',
  'links-as-text': 'Links and images in titles and labels were replaced by their text and address.',
  'numbers-removed': 'Numbered lists keep their order, but not their numbers.',
  'kept-as-source': 'Code, tables, HTML and similar content was kept as Markdown source in notes.',
  'moved-to-notes': 'Text after a list was moved to the notes of the idea above the list.',
  'separator-removed': 'Separator lines were left out.',
  'references-lost':
    'Some references were left out, because an idea is missing or connected twice.',
};

export function decodeMarkdown(source: string, options: DecodeOptions = {}): DecodeResult {
  const { fallbackTitle = 'Untitled', createId = createRandomId } = options;
  // The parser treats line breaks in the same way.
  const text = withoutByteOrderMark(source).replace(/\r\n?/g, '\n');
  const { frontMatter, body: content } = splitFrontMatter(text);
  const { body, references } = splitReferences(content);
  let outline: Outline;
  try {
    outline = new OutlineReader(body, frontMatter).read(parseBlocks(body));
  } catch (error) {
    if (isStackOverflow(error)) return failure('too-deep', 'The content is nested too deeply.');
    throw error;
  }

  const { root, warnings } = outline;
  if (root.title === undefined) warnings.set('no-title', 1);
  const nodes: Record<NodeId, IdeaNode> = {};
  const anchors = new Map<string, NodeId>();
  const rootId = addNodes(root, fallbackTitle, nodes, anchors, createId);
  addReferences(references, nodes, anchors, (code, line) => {
    if (!warnings.has(code)) warnings.set(code, line);
  });
  const diagnostics = [...warnings].map(([code, line]): Diagnostic => {
    return { severity: 'warning', code, message: WARNINGS[code] ?? code, line };
  });
  return checkedDocument({ documentId: createId(), rootId, nodes }, diagnostics);
}

/** Settings at the start of a file, which are not part of Markdown. They are kept, not read. */
function splitFrontMatter(text: string): { frontMatter: string | undefined; body: string } {
  const match = /^---\n(?=[\w-]+:)[^]*?\n(?:---|\.\.\.)(?:\n|$)/.exec(text)?.[0];
  if (match === undefined) return { frontMatter: undefined, body: text };
  // Blank lines keep the line numbers right.
  const lineCount = match.split('\n').length - 1;
  return { frontMatter: match.trimEnd(), body: '\n'.repeat(lineCount) + text.slice(match.length) };
}

/** Iterative, because lists can be nested deeply. Returns the ID of the top idea. */
function addNodes(
  root: Idea,
  fallbackTitle: string,
  nodes: Record<NodeId, IdeaNode>,
  anchors: Map<string, NodeId>,
  createId: () => string,
): string {
  const rootId = createId();
  const pending = [{ idea: root, id: rootId }];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { idea, id } = next;
    const children = idea.children.map((child) => ({ idea: child, id: createId() }));
    pending.push(...children);
    const notes = notesOf(idea);
    if (idea.anchor !== undefined) anchors.set(idea.anchor, id);
    nodes[id] = {
      id,
      title: idea.title ?? (idea === root ? fallbackTitle : ''),
      ...(notes !== undefined && { notes }),
      children: children.map((child) => child.id),
    };
  }
  return rootId;
}

function addReferences(
  references: readonly NamedReference[],
  nodes: Record<NodeId, IdeaNode>,
  anchors: ReadonlyMap<string, NodeId>,
  warn: (code: DiagnosticCode, line: number) => void,
): void {
  const isConnected = (from: IdeaNode, to: IdeaNode) =>
    from.references?.some(({ toId }) => toId === to.id) ?? false;
  for (const { from, to, arrows, label, lost, line } of references) {
    const start = nodes[anchors.get(from) ?? ''];
    const end = nodes[anchors.get(to) ?? ''];
    if (!start || !end || start === end || isConnected(start, end) || isConnected(end, start)) {
      warn('references-lost', line);
      continue;
    }
    if (lost?.formatting) warn('formatting-removed', line);
    if (lost?.links) warn('links-as-text', line);
    const reference = { toId: end.id, arrows, ...(label !== undefined && { label }) };
    nodes[start.id] = { ...start, references: [...(start.references ?? []), reference] };
  }
}

/** A single quote is how notes are exported. Its text can be anything, so it is taken literally. */
function notesOf({ notes }: Idea): string | undefined {
  const [first] = notes;
  if (!first) return undefined;
  if (notes.length === 1 && first.isQuote) {
    return first.lines.map((line) => line.replace(/^ {0,3}> ?/, '')).join('\n');
  }
  return notes.map(({ lines }) => lines.join('\n').trimEnd()).join('\n\n');
}
