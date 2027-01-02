import type { NodeId } from './node.ts';
import type { Query } from './query.ts';
import type { DocumentItem } from './references.ts';
import type { DocumentSnapshot } from './snapshot.ts';

export interface SearchOptions {
  /** Searches the notes, too. By default true. */
  readonly notes?: boolean;
}

/**
 * The ideas whose title and notes match the query, and the references whose label does. They are in
 * reading order, each reference after the idea where it starts. A query that only excludes finds no
 * references.
 */
export function findItems(
  document: DocumentSnapshot,
  query: Query,
  { notes: withNotes = true }: SearchOptions = {},
): readonly DocumentItem[] {
  if (query.isEmpty) return [];
  return document.readingOrder().flatMap((id): DocumentItem[] => {
    const { title = '', notes, references = [] } = document.get(id) ?? {};
    const isFound = query.matches(withNotes && notes ? [title, notes] : [title]);
    const found = query.onlyExcludes
      ? []
      : references.filter(({ label }) => label !== undefined && query.matches([label]));
    return [
      ...(isFound ? [{ nodeId: id }] : []),
      ...found.map(({ toId }) => ({ fromId: id, toId })),
    ];
  });
}

/** The ideas among the items, and both ideas of each reference. */
export function ideasOf(items: readonly DocumentItem[]): ReadonlySet<NodeId> {
  return new Set(
    items.flatMap((item) => ('nodeId' in item ? item.nodeId : [item.fromId, item.toId])),
  );
}
