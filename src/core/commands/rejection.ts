import type { NodeId } from '../model/node.ts';
import type { OperationError } from '../result.ts';

/** Ends the staging of a command. It never leaves this folder: `runCommand` returns a failure. */
export class Rejection extends Error {
  readonly reason: OperationError;

  constructor(reason: OperationError) {
    super(reason.message);
    this.reason = reason;
  }
}

export function reject(code: OperationError['code'], message: string, nodeId?: NodeId): never {
  throw new Rejection({ code, message, ...(nodeId !== undefined && { nodeId }) });
}
