/** Bounds that keep hostile or runaway input from exhausting the application. */
export interface Limits {
  readonly nodes: number;
  /** In UTF-16 code units, like all text lengths here. */
  readonly titleLength: number;
  readonly notesLength: number;
  /** Of a reference. */
  readonly labelLength: number;
  readonly idLength: number;
  /** Nesting of one node's metadata, or of the presentation data. */
  readonly metadataDepth: number;
  /** Number of values in one node's metadata, or in the presentation data. */
  readonly metadataValues: number;
  /** References that start at one node. */
  readonly references: number;
  readonly historyEntries: number;
  /** Changed nodes summed over the whole history, which bounds its memory. */
  readonly historyNodeChanges: number;
}

/** There is no limit on tree depth other than the number of nodes. */
export const DEFAULT_LIMITS: Limits = Object.freeze({
  nodes: 50_000,
  titleLength: 10_000,
  notesLength: 100_000,
  labelLength: 1_000,
  idLength: 200,
  metadataDepth: 32,
  metadataValues: 10_000,
  references: 1_000,
  historyEntries: 500,
  historyNodeChanges: 200_000,
});
