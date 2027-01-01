import type { BranchesData, DocumentSnapshot, NodeId } from '../core/index.ts';
import type { ActionContext } from './actions.ts';

/** Browsers pass on custom formats between their own pages; other programs see the plain text. */
const BRANCHES_TYPE = 'application/x-braintornado+json';

/** Shared by all editors of the page. */
let lastCopy: { readonly json: string; readonly text: string } | undefined;

/**
 * Copy, cut and paste of selected branches while the diagram has the focus, through the clipboard
 * events of the browser, so that its menu commands work too. Browsers do not agree on the target of
 * these events when no text is selected, so they are received at the document.
 */
export function attachClipboard(
  element: SVGSVGElement,
  { session, view, execute }: ActionContext,
  signal: AbortSignal,
): void {
  const listen = (type: 'copy' | 'cut' | 'paste', listener: (event: ClipboardEvent) => void) => {
    const onEvent = (event: ClipboardEvent) => {
      const { activeElement } = element.getRootNode() as Document | ShadowRoot;
      if (activeElement === element) listener(event);
    };
    element.ownerDocument.addEventListener(type, onEvent, { signal });
  };
  const copy = (event: ClipboardEvent): boolean => {
    const { document } = session;
    const branches = document.branchesData(view.selectedIds);
    if (!event.clipboardData || branches.rootIds.length === 0) return false;
    lastCopy = {
      json: JSON.stringify(branches),
      text: branches.rootIds.map((id) => outlineOf(document, id)).join('\n'),
    };
    event.clipboardData.setData(BRANCHES_TYPE, lastCopy.json);
    event.clipboardData.setData('text/plain', lastCopy.text);
    event.preventDefault();
    return true;
  };

  listen('copy', copy);
  listen('cut', (event) => {
    const ids = session.document.topmostOf(view.selectedIds);
    // The root cannot be removed, so it cannot be cut either.
    if (ids[0] === session.document.rootId || !copy(event)) return;
    const commands = ids.map((nodeId) => ({ type: 'delete-branch', nodeId }) as const);
    execute({ type: 'batch', commands }, 'Cut');
  });
  listen('paste', (event) => {
    const parentId = view.activeId;
    const branches = parseBranches(copiedJson(event.clipboardData));
    if (parentId === undefined || !branches) return;
    event.preventDefault();
    const result = execute({ type: 'insert-branches', parentId, branches }, 'Paste');
    if (result) view.select(...result.created);
  });
}

/** Uses the last copy of this page when the browser has kept only its text, as Firefox may do. */
function copiedJson(data: DataTransfer | null): string | undefined {
  const json = data?.getData(BRANCHES_TYPE);
  return json || (lastCopy && data?.getData('text/plain') === lastCopy.text ? lastCopy.json : '');
}

/** The content may be anything: the core checks it when it is inserted. */
function parseBranches(json: string | undefined): BranchesData | undefined {
  if (!json) return undefined;
  try {
    return JSON.parse(json) as BranchesData;
  } catch {
    return undefined;
  }
}

/** Titles as indented lines, for pasting into other programs. */
function outlineOf(document: DocumentSnapshot, branchId: NodeId): string {
  const baseLevel = document.ancestorsOf(branchId).length;
  return [branchId, ...document.descendantsOf(branchId)]
    .map((id) => {
      const indent = '\t'.repeat(document.ancestorsOf(id).length - baseLevel);
      return indent + (document.get(id)?.title ?? '').replaceAll(/\s+/g, ' ');
    })
    .join('\n');
}
