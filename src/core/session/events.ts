import type { NodeChange } from '../commands/changes.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';

interface EventBase {
  readonly revision: number;
  readonly previousRevision: number;
  /** Who caused the change, as given by the caller. */
  readonly origin: string | undefined;
  /** The document right after this change, which may be older than the session's current one. */
  readonly document: DocumentSnapshot;
  readonly previousDocument: DocumentSnapshot;
}

export interface EditEvent extends EventBase {
  readonly type: 'edit' | 'undo' | 'redo';
  /** Undo and redo carry the ID of the edit they revert or repeat. */
  readonly transactionId: number;
  readonly label: string | undefined;
  /** What happened to the document. For undo, this is the reverse of the original edit. */
  readonly changes: readonly NodeChange[];
}

/** A different document replaced the previous one. */
export interface LoadEvent extends EventBase {
  readonly type: 'load';
}

export type DocumentEvent = EditEvent | LoadEvent;
export type DocumentListener = (event: DocumentEvent) => void;
