import type {
  DocumentCommand,
  DocumentSession,
  ExecuteSuccess,
  NodeId,
  SingleCommand,
} from '../core/index.ts';
import type { TitleEdit } from './title-editor.ts';
import { newIdeaEdit, renameEdit } from './title-edits.ts';
import { neighborOf, type Direction, type ViewState } from '../view/index.ts';

/** What actions work with. */
export interface ActionContext {
  readonly session: DocumentSession;
  readonly view: ViewState;
  /**
   * Runs a command and reports a rejection to the user; undefined when it was rejected. `restore` is
   * called before the report, which a host may drop at the next change of the document.
   */
  execute(
    command: DocumentCommand,
    label: string,
    restore?: () => void,
  ): ExecuteSuccess | undefined;
  editTitle(edit: TitleEdit): void;
}

export interface Action {
  /** Name for buttons and menus. */
  readonly label: string;
  isAvailable(): boolean;
  run(): void;
}

export type ActionName = keyof ReturnType<typeof createActions>;

/**
 * Everything the user can do to the document and the selection by key or button. To add an action,
 * add it here; bind a key to it in `default-keys.ts` if it needs one.
 */
export function createActions(context: ActionContext) {
  const { session, view, execute, editTitle } = context;
  const always = () => true;

  const active = () => view.activeId;
  const hasActive = () => active() !== undefined;
  /** The active node unless it is the root. */
  const activeBranch = () => (active() === session.document.rootId ? undefined : active());
  /** The selected branches; empty when the root is selected, because it cannot move or go away. */
  const branches = () => {
    const ids = session.document.topmostOf(view.selectedIds);
    return ids[0] === session.document.rootId ? [] : ids;
  };
  const hasBranches = () => branches().length > 0;

  const addNode = (command: Parameters<typeof newIdeaEdit>[1]) => {
    const edit = newIdeaEdit(context, command);
    if (edit) editTitle(edit);
  };
  const node = { title: '' };
  const addChild = (parentId: NodeId) => addNode({ type: 'add-child', parentId, node });

  const go = (direction: Direction, mode: 'move' | 'extend'): Action => ({
    label: `${mode === 'move' ? 'Go' : 'Extend selection'} ${direction}`,
    isAvailable: always,
    run: () => {
      const from = active();
      if (from === undefined) return view.select(session.document.rootId);
      if (mode === 'move' && direction === 'right' && view.isCollapsed(from)) {
        return view.setCollapsed(from, false);
      }
      const to = neighborOf(view, from, direction);
      if (to === undefined) return;
      if (mode === 'extend') view.addToSelection(to);
      else view.select(to);
    },
  });

  const move = (label: string, step: -1 | 1): Action => {
    const destination = () => siblingMove(session, branches(), step);
    return {
      label,
      isAvailable: () => destination() !== undefined,
      run: () => {
        const command = destination();
        if (command) execute(command, label);
      },
    };
  };

  return {
    'add-child': {
      label: 'Add child',
      isAvailable: hasActive,
      run: () => {
        const id = active();
        if (id !== undefined) addChild(id);
      },
    },
    'add-sibling': {
      label: 'Add sibling',
      isAvailable: hasActive,
      run: () => {
        const siblingId = activeBranch();
        if (siblingId === undefined) addChild(session.document.rootId);
        else addNode({ type: 'insert-sibling', siblingId, position: 'after', node });
      },
    },
    rename: {
      label: 'Rename',
      isAvailable: hasActive,
      run: () => {
        const id = active();
        if (id !== undefined) editTitle(renameEdit(context, id));
      },
    },
    delete: {
      label: 'Delete',
      isAvailable: hasBranches,
      run: () => {
        const ids = branches();
        const next = selectionAfterDeleting(session, ids);
        const commands = ids.map((nodeId) => ({ type: 'delete-branch', nodeId }) as const);
        if (execute({ type: 'batch', commands }, 'Delete')) view.select(next);
      },
    },
    duplicate: {
      label: 'Duplicate',
      isAvailable: hasBranches,
      run: () => {
        const commands = branches().map(
          (nodeId) => ({ type: 'duplicate-branch', nodeId }) as const,
        );
        const result = execute({ type: 'batch', commands }, 'Duplicate');
        if (result) view.select(...result.created);
      },
    },
    'move-up': move('Move up', -1),
    'move-down': move('Move down', 1),
    undo: { label: 'Undo', isAvailable: () => session.canUndo, run: () => void session.undo() },
    redo: { label: 'Redo', isAvailable: () => session.canRedo, run: () => void session.redo() },
    'toggle-collapsed': {
      label: 'Collapse or expand',
      isAvailable: () => session.document.childrenOf(active() ?? '').length > 0,
      run: () => {
        const id = active();
        if (id !== undefined) view.setCollapsed(id, !view.isCollapsed(id));
      },
    },
    'clear-selection': {
      label: 'Clear selection',
      isAvailable: hasActive,
      run: () => view.select(),
    },
    'go-to-root': {
      label: 'Go to the root',
      isAvailable: always,
      run: () => view.select(session.document.rootId),
    },
    'go-left': go('left', 'move'),
    'go-right': go('right', 'move'),
    'go-up': go('up', 'move'),
    'go-down': go('down', 'move'),
    'extend-left': go('left', 'extend'),
    'extend-right': go('right', 'extend'),
    'extend-up': go('up', 'extend'),
    'extend-down': go('down', 'extend'),
  } satisfies Record<string, Action>;
}

/** Moves branches one step among their siblings; undefined when that is not possible. */
function siblingMove(
  { document }: DocumentSession,
  nodeIds: readonly NodeId[],
  step: -1 | 1,
): SingleCommand | undefined {
  const [first] = nodeIds;
  const parentId = first === undefined ? undefined : document.parentOf(first);
  if (first === undefined || parentId === undefined) return undefined;
  if (nodeIds.some((id) => document.parentOf(id) !== parentId)) return undefined;
  const siblings = document.get(parentId)?.children ?? [];
  // The nodes are in sibling order, so all others before the first one stay before it.
  const index = siblings.indexOf(first) + step;
  if (index < 0 || index > siblings.length - nodeIds.length) return undefined;
  return { type: 'move-branches', nodeIds, parentId, index };
}

/** The next remaining sibling, else the previous one, else the parent. */
function selectionAfterDeleting({ document }: DocumentSession, ids: readonly NodeId[]): NodeId {
  const deleted = new Set(ids);
  const last = ids.at(-1) as NodeId;
  const parentId = document.parentOf(last) as NodeId;
  const siblings = document.get(parentId)?.children ?? [];
  const position = siblings.indexOf(last);
  const candidates = [...siblings.slice(position), ...siblings.slice(0, position).reverse()];
  return candidates.find((id) => !deleted.has(id)) ?? parentId;
}
