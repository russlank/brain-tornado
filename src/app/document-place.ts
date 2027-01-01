/**
 * Where the open document is kept, and where saving writes to. Today this is always a file on the
 * device, but saving does not depend on that.
 */
export interface DocumentPlace {
  /** For the user. */
  readonly name: string;
  /** Whether writing needs no question to the user. */
  readonly canWriteUnasked: boolean;
  /**
   * Replaces the content completely or not at all. Rejects with a message for the user, also when
   * the content is not what was last read or written here: it may be newer work.
   */
  write(text: string): Promise<void>;
}
