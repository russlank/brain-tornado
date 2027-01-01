import { DEFAULT_LIMITS, type Limits } from '../limits.ts';
import type { Issue } from '../result.ts';
import { copyJsonObject, idProblem, textProblem } from './content.ts';
import { isRecord } from './json.ts';
import {
  ARROWS,
  createNode,
  createReference,
  isArrows,
  type IdeaNode,
  type NodeId,
  type NodeReference,
} from './node.ts';
import { DocumentSnapshot } from './snapshot.ts';
import { checkBranches, checkTree, type Branches, type Checked } from './tree.ts';

const DOCUMENT_FIELDS = ['documentId', 'presentation', 'rootId', 'nodes'];
const BRANCHES_FIELDS = ['rootIds', 'nodes'];
const NODE_FIELDS = ['id', 'title', 'notes', 'metadata', 'references', 'children'];
const REFERENCE_FIELDS = ['toId', 'arrows', 'label'];

/** Enough to understand what is wrong without flooding the caller. */
export const MAX_ISSUES = 100;

/** Checks untrusted document data and copies it into a snapshot. */
export function readDocument(
  input: unknown,
  limits: Limits = DEFAULT_LIMITS,
): Checked<DocumentSnapshot> {
  if (!isRecord(input)) return notAnObject('document');
  const issues = unknownFields(input, DOCUMENT_FIELDS);

  const documentIdProblem = idProblem(input.documentId, limits);
  if (documentIdProblem) issues.push({ code: 'invalid-id', message: documentIdProblem });
  const presentation =
    input.presentation === undefined
      ? undefined
      : copyJsonObject('presentation', input.presentation, limits);
  if (presentation?.problem) issues.push(presentation.problem);

  const rootProblem = idProblem(input.rootId, limits);
  if (rootProblem) issues.push({ code: 'invalid-id', message: `Root: ${rootProblem}` });

  const tree = readLinked(input.nodes, issues, limits, (nodes) =>
    checkTree(input.rootId as NodeId, nodes),
  );
  if (tree.issues) return tree;
  const properties = {
    documentId: input.documentId as string,
    ...(presentation?.value && { presentation: presentation.value }),
  };
  return { value: new DocumentSnapshot(properties, tree.value) };
}

/** Checks and copies untrusted branches that will be inserted into a document. */
export function readBranches(
  input: unknown,
  limits: Limits,
): Checked<Branches & { readonly rootIds: ReadonlySet<NodeId> }> {
  if (!isRecord(input)) return notAnObject('data of the branches');
  const issues = unknownFields(input, BRANCHES_FIELDS);
  const list: readonly unknown[] = Array.isArray(input.rootIds) ? input.rootIds : [];
  const rootIds = new Set(list.filter((id) => typeof id === 'string'));
  if (rootIds.size === 0 || rootIds.size < list.length) {
    const message = '"rootIds" must be a list of different IDs, at least one.';
    issues.push({ code: 'invalid-structure', message });
  }
  const { value, issues: found } = readLinked(input.nodes, issues, limits, (nodes) =>
    checkBranches(rootIds, nodes),
  );
  return found ? { issues: found } : { value: { rootIds, ...value } };
}

/** Reads nodes and checks how they are linked. Fails also when the caller has found issues. */
function readLinked<T>(
  input: unknown,
  issues: Issue[],
  limits: Limits,
  check: (nodes: ReadonlyMap<NodeId, IdeaNode>) => Checked<T>,
): Checked<T> {
  const nodes = readNodes(input, issues, limits);
  // Links are checked only when all nodes are readable; otherwise the results would mislead.
  const checked: Checked<T> = issues.length > 0 ? { issues } : check(nodes);
  return checked.issues ? { issues: checked.issues.slice(0, MAX_ISSUES) } : checked;
}

function readNodes(input: unknown, issues: Issue[], limits: Limits): Map<NodeId, IdeaNode> {
  const nodes = new Map<NodeId, IdeaNode>();
  if (!isRecord(input)) {
    issues.push({ code: 'invalid-structure', message: '"nodes" must be an object.' });
    return nodes;
  }
  const entries = Object.entries(input);
  if (entries.length > limits.nodes) {
    issues.push({ code: 'limit-exceeded', message: `There are more than ${limits.nodes} nodes.` });
    return nodes;
  }
  for (const [key, value] of entries) {
    const node = readNode(key, value, issues, limits);
    if (node) nodes.set(key, node);
    if (issues.length >= MAX_ISSUES) break;
  }
  return nodes;
}

/** Checks and copies one untrusted node. Adds to `issues` and returns undefined when it is wrong. */
export function readNode(
  key: string,
  input: unknown,
  issues: Issue[],
  limits: Limits,
): IdeaNode | undefined {
  const issuesBefore = issues.length;
  const report = ({ code, message }: Issue) => issues.push({ code, message, nodeId: key });

  if (!isRecord(input)) {
    report({ code: 'invalid-structure', message: 'A node must be an object.' });
    return undefined;
  }
  unknownFields(input, NODE_FIELDS).forEach(report);

  const keyProblem = idProblem(key, limits);
  if (keyProblem) report({ code: 'invalid-id', message: keyProblem });
  if (input.id !== key) {
    report({ code: 'invalid-id', message: 'The ID of a node differs from its key.' });
  }

  const titleProblem = textProblem('title', input.title, limits);
  if (titleProblem) report(titleProblem);
  const notesProblem =
    input.notes === undefined ? undefined : textProblem('notes', input.notes, limits);
  if (notesProblem) report(notesProblem);
  const metadata =
    input.metadata === undefined ? undefined : copyJsonObject('metadata', input.metadata, limits);
  if (metadata?.problem) report(metadata.problem);

  const references = readReferences(input.references, report, limits);

  const { children } = input;
  if (!Array.isArray(children) || !children.every((child) => typeof child === 'string')) {
    report({ code: 'invalid-structure', message: '"children" must be a list of IDs.' });
    return undefined;
  }
  if (issues.length > issuesBefore) return undefined;

  return createNode({
    id: key,
    title: input.title as string,
    ...(input.notes !== undefined && { notes: input.notes as string }),
    ...(metadata?.value && { metadata: metadata.value }),
    references,
    children,
  });
}

function readReferences(
  input: unknown,
  report: (issue: Issue) => void,
  limits: Limits,
): readonly NodeReference[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) {
    report({ code: 'invalid-structure', message: '"references" must be a list.' });
    return [];
  }
  if (input.length > limits.references) {
    const message = `An idea has more than ${limits.references} references.`;
    report({ code: 'limit-exceeded', message });
    return [];
  }
  return input.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.toId !== 'string' || !isArrows(item.arrows)) {
      const message = `A reference needs "toId" and "arrows", which is ${ARROWS.map((name) => `"${name}"`).join(' or ')}.`;
      report({ code: 'invalid-structure', message });
      return [];
    }
    unknownFields(item, REFERENCE_FIELDS).forEach(report);
    const { toId, arrows, label } = item;
    const problem = label === undefined ? undefined : textProblem('label', label, limits);
    if (problem) {
      report(problem);
      return [];
    }
    return [createReference(toId, arrows, label as string | undefined)];
  });
}

function unknownFields(input: Record<string, unknown>, known: readonly string[]): Issue[] {
  return Object.keys(input)
    .filter((key) => !known.includes(key))
    .slice(0, MAX_ISSUES)
    .map((key) => ({ code: 'unknown-field', message: `Unknown field "${key.slice(0, 100)}".` }));
}

function notAnObject(what: string): { issues: Issue[] } {
  return { issues: [{ code: 'invalid-structure', message: `The ${what} must be an object.` }] };
}
