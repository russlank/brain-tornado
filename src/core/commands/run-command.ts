import type { NodeId } from '../model/node.ts';
import type { DocumentSnapshot } from '../model/snapshot.ts';
import type { Failure } from '../result.ts';
import { applyChanges, type CommandEffect } from './changes.ts';
import { Draft } from './draft.ts';
import { stageCommand, type CommandContext } from './handlers.ts';
import { receiveChanges } from './received-changes.ts';
import { reject, Rejection } from './rejection.ts';
import type { DocumentCommand } from './types.ts';

/** Commands that describe an edit; the other one brings its result. */
type StagedCommand = Exclude<DocumentCommand, { type: 'apply-changes' }>;

export interface CommandSuccess extends CommandEffect {
  readonly ok: true;
}

/** Runs a command without side effects: the given document is never changed. */
export function runCommand(
  document: DocumentSnapshot,
  command: DocumentCommand,
  context: CommandContext,
): CommandSuccess | Failure {
  try {
    // `?.` because a command from outside the type system may be null.
    return command?.type === 'apply-changes'
      ? { ok: true, ...receiveChanges(document, command.changes, context.limits) }
      : { ok: true, ...edit(document, command, context) };
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.reason };
    throw error;
  }
}

function edit(
  document: DocumentSnapshot,
  command: StagedCommand,
  context: CommandContext,
): CommandEffect {
  const draft = new Draft(document);
  const created = stage(draft, command, context).filter((id) => draft.get(id));
  const changes = draft.changes();
  return {
    document: changes.length > 0 ? applyChanges(document, changes) : document,
    changes,
    created,
  };
}

function stage(draft: Draft, command: StagedCommand, context: CommandContext): readonly NodeId[] {
  if (command?.type !== 'batch') {
    return stageCommand(draft, command, context) ?? [];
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
