import type { DocumentSnapshot, NodeId, SingleCommand } from '../core/index.ts';
import type { Point } from '../geometry/index.ts';
import type { DragHandler } from '../interaction/index.ts';
import { findDropPlace, type DropPlace } from '../layout/index.ts';
import type { DragPreview, SvgDiagram } from '../renderer-svg/index.ts';
import { toWorld, type ViewState } from '../view/index.ts';

type MoveCommand = Extract<SingleCommand, { type: 'move-branches' }>;

/** Turns a drag gesture into a preview and, when it ends at a valid place, into one command. */
export class BranchMove implements DragHandler {
  readonly #view: ViewState;
  readonly #diagram: SvgDiagram;
  readonly #onStart: () => void;
  readonly #execute: (command: MoveCommand) => void;
  #draggedIds: readonly NodeId[] = [];
  #command: MoveCommand | undefined;

  constructor(
    view: ViewState,
    diagram: SvgDiagram,
    onStart: () => void,
    execute: (command: MoveCommand) => void,
  ) {
    this.#view = view;
    this.#diagram = diagram;
    this.#onStart = onStart;
    this.#execute = execute;
  }

  /** Dragging a selected node takes the whole selection along. */
  start(nodeId: NodeId): void {
    this.#onStart();
    if (!this.#view.selectedIds.includes(nodeId)) this.#view.select(nodeId);
    this.#draggedIds = this.#view.document.topmostOf(this.#view.selectedIds);
  }

  move(point: Point): void {
    const { document, camera } = this.#view;
    const { layout } = this.#diagram;
    const place = layout && findDropPlace(layout, document.rootId, toWorld(camera, point));
    this.#command = place && moveTo(document, this.#draggedIds, place);
    const preview: DragPreview = {
      draggedIds: this.#draggedIds,
      place,
      parentId: this.#command?.parentId,
    };
    this.#diagram.showDrag(preview);
  }

  drop(): void {
    const command = this.#command;
    this.cancel();
    if (command) this.#execute(command);
  }

  cancel(): void {
    this.#draggedIds = [];
    this.#command = undefined;
    this.#diagram.showDrag();
  }
}

/** The command for a drop, or undefined when the place is not allowed. */
function moveTo(
  document: DocumentSnapshot,
  nodeIds: readonly NodeId[],
  { targetId, position }: DropPlace,
): MoveCommand | undefined {
  const around = [targetId, ...document.ancestorsOf(targetId)];
  // This also excludes the root, which is around every target.
  if (nodeIds.some((id) => around.includes(id))) return undefined;
  if (position === 'child') return { type: 'move-branches', nodeIds, parentId: targetId };
  const parentId = document.parentOf(targetId);
  if (parentId === undefined) return undefined;
  const others = document.get(parentId)?.children.filter((id) => !nodeIds.includes(id)) ?? [];
  const index = others.indexOf(targetId) + (position === 'after' ? 1 : 0);
  return { type: 'move-branches', nodeIds, parentId, index };
}
