import type { DocumentData } from './model.ts';

export type IdGenerator = () => string;

/**
 * Creates a random ID. `crypto.randomUUID` is not used because browsers offer it only on HTTPS
 * pages and localhost. The IDs are not secrets, and the engine checks new ones for collisions.
 */
export function createRandomId(): string {
  const part = () =>
    Math.floor(Math.random() * 2 ** 52)
      .toString(36)
      .padStart(11, '0');
  return part() + part();
}

/** Creates a valid document that contains only a root idea. */
export function createDocument(
  title: string,
  createId: IdGenerator = createRandomId,
): DocumentData {
  const rootId = createId();
  return {
    documentId: createId(),
    rootId,
    nodes: { [rootId]: { id: rootId, title, children: [] } },
  };
}
