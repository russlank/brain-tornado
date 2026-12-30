import { copyJsonObject, idProblem, textProblem } from './content.ts';
import { isRecord } from './json.ts';
import type { Limits } from './limits.ts';
import type { IdeaNode, NodeId } from './model.ts';
import type { Issue } from './result.ts';
import { buildSnapshot, type BuildResult } from './snapshot.ts';

const DOCUMENT_FIELDS = ['documentId', 'rootId', 'nodes', 'presentation'];
const BRANCH_FIELDS = ['rootId', 'nodes'];
const NODE_FIELDS = ['id', 'title', 'notes', 'metadata', 'children'];

/** Enough to understand what is wrong without flooding the caller. */
const MAX_ISSUES = 100;

/** Checks untrusted document data and copies it into a snapshot. */
export function readDocument(input: unknown, limits: Limits): BuildResult {
  if (!isRecord(input)) return invalid('The document must be an object.');
  const issues = unknownFields(input, DOCUMENT_FIELDS);

  const documentIdProblem = idProblem(input.documentId, limits);
  if (documentIdProblem) issues.push({ code: 'invalid-id', message: documentIdProblem });

  if (input.presentation === undefined) return readTree(input, {}, issues, limits);
  const presentation = copyJsonObject('presentation', input.presentation, limits);
  if (presentation.problem) issues.push(presentation.problem);
  return readTree(
    input,
    presentation.value ? { presentation: presentation.value } : {},
    issues,
    limits,
  );
}

/** Like `readDocument`, for a branch that will be inserted into a document. */
export function readBranch(input: unknown, limits: Limits): BuildResult {
  if (!isRecord(input)) return invalid('The branch must be an object.');
  const issues = unknownFields(input, BRANCH_FIELDS);
  return readTree({ ...input, documentId: 'branch' }, {}, issues, limits);
}

function readTree(
  input: Record<string, unknown>,
  extra: Pick<Parameters<typeof buildSnapshot>[0], 'presentation'>,
  issues: Issue[],
  limits: Limits,
): BuildResult {
  const rootProblem = idProblem(input.rootId, limits);
  if (rootProblem) issues.push({ code: 'invalid-id', message: `Root: ${rootProblem}` });

  if (!isRecord(input.nodes)) {
    issues.push({ code: 'invalid-structure', message: '"nodes" must be an object.' });
    return { issues };
  }
  const entries = Object.entries(input.nodes);
  if (entries.length > limits.nodes) {
    issues.push({ code: 'limit-exceeded', message: `There are more than ${limits.nodes} nodes.` });
    return { issues };
  }

  const nodes = new Map<NodeId, IdeaNode>();
  for (const [key, value] of entries) {
    const node = readNode(key, value, limits, issues);
    if (node) nodes.set(key, node);
    if (issues.length >= MAX_ISSUES) break;
  }
  // The tree is checked only when all nodes are readable; otherwise the results would mislead.
  if (issues.length > 0) return { issues: issues.slice(0, MAX_ISSUES) };

  const header = {
    documentId: input.documentId as string,
    rootId: input.rootId as NodeId,
    ...extra,
  };
  const result = buildSnapshot(header, nodes);
  return result.issues ? { issues: result.issues.slice(0, MAX_ISSUES) } : result;
}

function readNode(
  key: string,
  input: unknown,
  limits: Limits,
  issues: Issue[],
): IdeaNode | undefined {
  const before = issues.length;
  const report = (code: Issue['code'], message: string) =>
    issues.push({ code, message, nodeId: key });

  const keyProblem = idProblem(key, limits);
  if (keyProblem) report('invalid-id', keyProblem);
  if (!isRecord(input)) {
    report('invalid-structure', 'A node must be an object.');
    return undefined;
  }
  for (const issue of unknownFields(input, NODE_FIELDS)) report(issue.code, issue.message);
  if (input.id !== key) report('invalid-id', 'The ID of a node differs from its key.');

  const titleProblem = textProblem('title', input.title, limits);
  if (titleProblem) report(titleProblem.code, titleProblem.message);
  if (input.notes !== undefined) {
    const problem = textProblem('notes', input.notes, limits);
    if (problem) report(problem.code, problem.message);
  }
  const metadata =
    input.metadata === undefined ? undefined : copyJsonObject('metadata', input.metadata, limits);
  if (metadata?.problem) report(metadata.problem.code, metadata.problem.message);

  const children: unknown = input.children;
  if (!Array.isArray(children) || !children.every((child) => typeof child === 'string')) {
    report('invalid-structure', '"children" must be a list of IDs.');
    return undefined;
  }
  if (issues.length > before) return undefined;

  return createNode({
    id: key,
    title: input.title as string,
    ...(input.notes !== undefined && { notes: input.notes as string }),
    ...(metadata?.value && { metadata: metadata.value }),
    children,
  });
}

/** Freezes a node whose values are already checked. */
export function createNode(node: IdeaNode): IdeaNode {
  return Object.freeze({ ...node, children: Object.freeze([...node.children]) });
}

function unknownFields(input: Record<string, unknown>, known: readonly string[]): Issue[] {
  return Object.keys(input)
    .filter((key) => !known.includes(key))
    .slice(0, MAX_ISSUES)
    .map((key) => ({ code: 'unknown-field', message: `Unknown field "${key.slice(0, 100)}".` }));
}

function invalid(message: string): BuildResult {
  return { issues: [{ code: 'invalid-structure', message }] };
}
