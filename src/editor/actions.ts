import type {
  DocumentCommand,
  DocumentSession,
  ExecuteSuccess,
  NodeId,
  Reference,
  SingleCommand,
} from '../core/index.ts';
import { deleteBranches } from './delete-branches.ts';
import type { NewReference } from './new-reference.ts';
import { createReferenceActions } from './reference-actions.ts';
import type { TextEdit } from './text-editor.ts';
import { labelEdit, newIdeaEdit, renameEdit } from './text-edits.ts';
import {
  neighborOf,
  oneLevelLess,
  oneLevelMore,
  onlyMainBranches,
  panBy,
  type Direction,
  type ViewState,
  wholeBranch,
} from '../view/index.ts';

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
  /** Tells the user something that is no error. */
  tell(message: string): void;
  editText(edit: TextEdit): void;
  zoomBy(factor: number): void;
  fitToView(): void;
  /** Connects two ideas and selects their reference. */
  connect(fromId: NodeId, toId: NodeId): void;
  readonly newReference: Pick<NewReference, 'isStarted' | 'start' | 'choose' | 'cancel'>;
  /** Missing when the host does not show notes. */
  readonly showNotes?: ((id: NodeId) => void) | undefined;
}

export interface Action {
  /** Name for buttons and menus. */
  readonly label: string;
  isAvailable(): boolean;
  run(): void;
  /** The action places the view itself, so the active idea is not brought into view after it. */
  readonly placesView?: true;
}

const ZOOM_STEP = 1.25;
/** Pixels that one key press pans. */
const PAN_STEP = 80;

export type ActionName = keyof ReturnType<typeof createActions>;

/**
 * Everything the user can do to the document and the selection by key or button. To add an action,
 * add it here; bind a key to it in `default-keys.ts` if it needs one.
 */
export function createActions(context: ActionContext) {
  const { session, view, execute, editText } = context;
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
    if (edit) editText(edit);
  };
  /** An action that does something else while a reference is selected. */
  const orWithReference = (action: Action, run: (reference: Reference) => void): Action => ({
    ...action,
    isAvailable: () => view.selectedReference !== undefined || action.isAvailable(),
    run: () => {
      const reference = view.selectedReference;
      if (reference) run(reference);
      else action.run();
    },
  });

  const node = { title: '' };
  const addChild = (parentId: NodeId) => addNode({ type: 'add-child', parentId, node });

  const go = (direction: Direction, mode: 'move' | 'extend'): Action =>
    orWithReference(
      {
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
      },
      ({ fromId, toId }) => view.select(direction === 'left' || direction === 'up' ? fromId : toId),
    );

  /** Moves the view, so the diagram goes the other way. */
  const pan = (direction: Direction, x: number, y: number): Action => ({
    label: `Pan ${direction}`,
    isAvailable: always,
    run: () => view.setCamera(panBy(view.camera, { x: -x * PAN_STEP, y: -y * PAN_STEP })),
    placesView: true,
  });

  const move = (
    label: string,
    moveOf: (session: DocumentSession, ids: readonly NodeId[]) => SingleCommand | undefined,
  ): Action => {
    const destination = () => moveOf(session, branches());
    return {
      label,
      isAvailable: () => destination() !== undefined,
      run: () => {
        const command = destination();
        if (command) execute(command, label);
      },
    };
  };

  /** A step past an idea that the filter hides would look like no step, or like a wrong one. */
  const withAllSiblings = (action: Action): Action => ({
    ...action,
    isAvailable: () => {
      const parentId = session.document.parentOf(branches()[0] ?? '');
      const all = session.document.get(parentId ?? '')?.children ?? [];
      const shown = parentId === undefined ? [] : view.visibleChildrenOf(parentId);
      return all.length === shown.length && action.isAvailable();
    },
  });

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
    rename: orWithReference(
      {
        label: 'Rename',
        isAvailable: hasActive,
        run: () => {
          const id = active();
          if (id !== undefined) editText(renameEdit(context, id));
        },
      },
      (reference) => editText(labelEdit(context, reference)),
    ),
    delete: orWithReference(
      {
        label: 'Delete',
        isAvailable: hasBranches,
        run: () => {
          const ids = branches();
          const next = selectionAfterDeleting(session, ids);
          if (deleteBranches(context, ids, 'Delete')) view.select(next);
        },
      },
      ({ fromId, toId }) => execute({ type: 'remove-reference', fromId, toId }, 'Delete reference'),
    ),
    duplicate: {
      label: 'Duplicate',
      isAvailable: hasBranches,
      run: () => {
        const result = execute({ type: 'duplicate-branches', nodeIds: branches() }, 'Duplicate');
        if (result) view.select(...result.created);
      },
    },
    ...createReferenceActions(context),
    'move-up': withAllSiblings(move('Move up', (...args) => siblingMove(...args, -1))),
    'move-down': withAllSiblings(move('Move down', (...args) => siblingMove(...args, 1))),
    'move-out': move('Move out one level', moveOut),
    'move-in': withAllSiblings(move('Move into the idea above', moveIn)),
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
    'toggle-all-levels': {
      label: 'Collapse or expand all levels',
      isAvailable: () => session.document.childrenOf(active() ?? '').length > 0,
      run: () => {
        const id = active();
        if (id === undefined) return;
        const isCollapsed = !view.isCollapsed(id);
        view.collapseOnly(wholeBranch(view, id, isCollapsed));
        // Also when it was a filter that had left nothing below.
        view.setCollapsed(id, isCollapsed);
      },
    },
    'expand-level': {
      label: 'Show one level more',
      isAvailable: () => view.collapsedIds.size > 0,
      run: () => view.collapseOnly(oneLevelMore(view) ?? []),
    },
    'collapse-level': {
      label: 'Show one level less',
      isAvailable: () => oneLevelLess(view) !== undefined,
      run: () => view.collapseOnly(oneLevelLess(view) ?? view.collapsedIds),
    },
    'expand-all': {
      label: 'Expand all',
      isAvailable: () => view.collapsedIds.size > 0,
      run: () => view.collapseOnly([]),
    },
    'collapse-all': {
      label: 'Collapse all',
      isAvailable: () => oneLevelLess(view) !== undefined,
      run: () => view.collapseOnly(onlyMainBranches(view)),
    },
    'show-notes': {
      label: 'Notes',
      isAvailable: () => hasActive() && context.showNotes !== undefined,
      run: () => {
        const id = active();
        if (id !== undefined) context.showNotes?.(id);
      },
    },
    'zoom-in': {
      label: 'Zoom in',
      isAvailable: always,
      run: () => context.zoomBy(ZOOM_STEP),
      placesView: true,
    },
    'zoom-out': {
      label: 'Zoom out',
      isAvailable: always,
      run: () => context.zoomBy(1 / ZOOM_STEP),
      placesView: true,
    },
    'fit-to-view': {
      label: 'Show the whole diagram',
      isAvailable: always,
      run: () => context.fitToView(),
      placesView: true,
    },
    'pan-left': pan('left', -1, 0),
    'pan-right': pan('right', 1, 0),
    'pan-up': pan('up', 0, -1),
    'pan-down': pan('down', 0, 1),
    'clear-selection': orWithReference(
      { label: 'Clear selection', isAvailable: hasActive, run: () => view.select() },
      () => view.select(),
    ),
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

interface SiblingGroup {
  readonly first: NodeId;
  readonly parentId: NodeId;
  readonly siblings: readonly NodeId[];
}

/** Where the nodes are, if all of them have the same parent. */
function siblingGroup(
  { document }: DocumentSession,
  nodeIds: readonly NodeId[],
): SiblingGroup | undefined {
  const [first] = nodeIds;
  const parentId = first === undefined ? undefined : document.parentOf(first);
  if (first === undefined || parentId === undefined) return undefined;
  if (nodeIds.some((id) => document.parentOf(id) !== parentId)) return undefined;
  return { first, parentId, siblings: document.get(parentId)?.children ?? [] };
}

/** Makes branches the next siblings of their parent. */
function moveOut(session: DocumentSession, nodeIds: readonly NodeId[]): SingleCommand | undefined {
  const group = siblingGroup(session, nodeIds);
  const parentId = group && session.document.parentOf(group.parentId);
  if (!group || parentId === undefined) return undefined;
  const index = (session.document.get(parentId)?.children ?? []).indexOf(group.parentId) + 1;
  return { type: 'move-branches', nodeIds, parentId, index };
}

/** Makes branches the last children of the sibling before them. */
function moveIn(session: DocumentSession, nodeIds: readonly NodeId[]): SingleCommand | undefined {
  const group = siblingGroup(session, nodeIds);
  const parentId = group?.siblings[group.siblings.indexOf(group.first) - 1];
  return parentId === undefined ? undefined : { type: 'move-branches', nodeIds, parentId };
}

/** Moves branches one step among their siblings; undefined when that is not possible. */
function siblingMove(
  session: DocumentSession,
  nodeIds: readonly NodeId[],
  step: -1 | 1,
): SingleCommand | undefined {
  const group = siblingGroup(session, nodeIds);
  if (!group) return undefined;
  const { first, parentId, siblings } = group;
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
