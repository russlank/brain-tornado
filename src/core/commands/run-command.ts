import type { NodeId } from '../model/node.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import type { Failure } from '../result.ts';
import { applyChanges, type NodeChange } from './changes.ts';
import { Draft } from './draft.ts';
import { stageCommand, type CommandContext } from './handlers.ts';
import { reject, Rejection } from './rejection.ts';
import type { DocumentCommand } from './types.ts';

export interface CommandSuccess {
  readonly ok: true;
  readonly document: DocumentSnapshot;
  /** Empty when the command had no effect; `document` is then the original object. */
  readonly changes: readonly NodeChange[];
  /** For each added node or branch still present at the end, its top node, in command order. */
  readonly created: readonly NodeId[];
}

/** Runs a command without side effects: the given document is never changed. */
export function runCommand(
  document: DocumentSnapshot,
  command: DocumentCommand,
  context: CommandContext,
): CommandSuccess | Failure {
  const draft = new Draft(document);
  try {
    const created = stage(draft, command, context).filter((id) => draft.get(id));
    const changes = draft.changes();
    return {
      ok: true,
      document: changes.length > 0 ? applyChanges(document, changes) : document,
      changes,
      created,
    };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.reason };
    throw error;
  }
}

function stage(draft: Draft, command: DocumentCommand, context: CommandContext): NodeId[] {
  // `?.` because a command from outside the type system may be null.
  if (command?.type !== 'batch') {
    const id = stageCommand(draft, command, context);
    return id === undefined ? [] : [id];
  }
  if (!Array.isArray(command.commands)) {
    reject('invalid-command', 'A batch needs a list of commands.');
  }
  return command.commands.flatMap((single, step) => {
    try {
      return stageCommand(draft, single, context) ?? [];
    } catch (error) {
      throw error instanceof Rejection ? new Rejection({ ...error.reason, step }) : error;
    }
  });
}
