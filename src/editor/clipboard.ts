import type { BranchData, DocumentSnapshot, NodeId } from '../core/index.ts';
import type { ActionContext } from './actions.ts';

/** Browsers pass on custom formats between their own pages; other programs see the plain text. */
const BRANCHES_TYPE = 'application/x-braintornado+json';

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
  const selectedBranches = () => session.document.topmostOf(view.selectedIds);
  const listen = (type: 'copy' | 'cut' | 'paste', listener: (event: ClipboardEvent) => void) => {
    const onEvent = (event: ClipboardEvent) => {
      const { activeElement } = element.getRootNode() as Document | ShadowRoot;
      if (activeElement === element) listener(event);
    };
    element.ownerDocument.addEventListener(type, onEvent, { signal });
  };
  const copy = (event: ClipboardEvent): boolean => {
    const ids = selectedBranches();
    if (!event.clipboardData || ids.length === 0) return false;
    const { document } = session;
    const branches = ids.map((id) => document.branchData(id));
    event.clipboardData.setData(BRANCHES_TYPE, JSON.stringify(branches));
    event.clipboardData.setData('text/plain', ids.map((id) => outlineOf(document, id)).join('\n'));
    event.preventDefault();
    return true;
  };

  listen('copy', copy);
  listen('cut', (event) => {
    const ids = selectedBranches();
    // The root cannot be removed, so it cannot be cut either.
    if (ids[0] === session.document.rootId || !copy(event)) return;
    const commands = ids.map((nodeId) => ({ type: 'delete-branch', nodeId }) as const);
    execute({ type: 'batch', commands }, 'Cut');
  });
  listen('paste', (event) => {
    const parentId = view.activeId;
    const branches = readBranches(event.clipboardData?.getData(BRANCHES_TYPE));
    if (parentId === undefined || !branches) return;
    event.preventDefault();
    // The core checks the content of each branch and gives it new IDs.
    const commands = branches.map(
      (branch) => ({ type: 'insert-branch', parentId, branch }) as const,
    );
    const result = execute({ type: 'batch', commands }, 'Paste');
    if (result) view.select(...result.created);
  });
}

function readBranches(json: string | undefined): BranchData[] | undefined {
  if (!json) return undefined;
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) && value.length > 0 ? (value as BranchData[]) : undefined;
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
