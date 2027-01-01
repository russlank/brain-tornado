import { expect, test } from 'vitest';
import {
  createDocument,
  createSession,
  type Arrows,
  type DocumentData,
  type EditEvent,
  type NodeId,
  type SingleCommand,
} from '../../src/core/index.ts';
import { DEFAULT_LIMITS } from '../../src/core/limits.ts';
import { readDocument } from '../../src/core/model/read.ts';
import { counterIds, openSession } from './helpers.ts';

/** Small seeded generator (mulberry32), so that a failing sequence can be repeated. */
function seededRandom(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}

/** Picks nodes and positions blindly, so many commands are invalid on purpose. */
function randomCommand(random: (below: number) => number, ids: NodeId[]): SingleCommand {
  const id = () => ids[random(ids.length)] as NodeId;
  const node = { title: `t${random(100)}` };
  switch (random(12)) {
    case 0:
    case 1:
      return { type: 'add-child', parentId: id(), index: random(3), node };
    case 2:
      return { type: 'insert-sibling', siblingId: id(), position: 'before', node };
    case 3:
      return {
        type: 'update-node',
        nodeId: id(),
        changes: { notes: [null, '', 'n'][random(3)] as string | null },
      };
    case 4:
      return { type: 'delete-branch', nodeId: id() };
    case 5:
    case 6:
      return { type: 'move-branch', nodeId: id(), parentId: id(), index: random(3) };
    case 7:
      return { type: 'reorder', nodeId: id(), index: random(3) };
    case 8:
    case 9:
      return {
        type: 'set-reference',
        fromId: id(),
        toId: id(),
        arrows: (['none', 'end', 'both'] as const)[random(3)] as Arrows,
        ...(random(2) === 0 && { label: ['', 'x', 'y'][random(3)] as string }),
      };
    case 10:
      return { type: 'remove-reference', fromId: id(), toId: id() };
    default:
      return { type: 'duplicate-branches', nodeIds: random(2) === 0 ? [id()] : [id(), id()] };
  }
}

test.each(Array.from({ length: 30 }, (_, i) => i + 1))('random edits, seed %i', (seed) => {
  const random = seededRandom(seed);
  const createId = counterIds('n');
  const opened = createSession(createDocument('Root', createId), {
    createId,
    limits: { nodes: 200 },
  });
  if (!opened.ok) throw new Error(opened.error.message);
  const { session } = opened;
  // Another session follows through the events alone, which reach it as JSON.
  const follower = openSession(session.document.toData());
  session.subscribe((event) => {
    const { changes } = JSON.parse(JSON.stringify(event)) as EditEvent;
    expect(follower.execute({ type: 'apply-changes', changes })).toMatchObject({ changed: true });
  });

  // The expected content at each history position.
  const states: DocumentData[] = [session.document.toData()];
  let position = 0;
  let rejected = 0;

  for (let i = 0; i < 300; i++) {
    const action = random(10);
    if (action === 0) {
      expect(session.undo()).toBe(position > 0);
      position = Math.max(0, position - 1);
    } else if (action === 1) {
      expect(session.redo()).toBe(position < states.length - 1);
      position = Math.min(states.length - 1, position + 1);
    } else {
      const ids = Object.keys(session.document.toData().nodes);
      const commands = Array.from({ length: 1 + random(3) }, () => randomCommand(random, ids));
      const result = session.execute({ type: 'batch', commands });
      if (!result.ok) rejected += 1;
      else if (result.changed) states.splice(++position, Infinity, session.document.toData());
    }
    const data = session.document.toData();
    expect(data).toStrictEqual(states[position]);
    expect(follower.document.toData()).toStrictEqual(data);
    expect(Object.keys(data.nodes)).toHaveLength(session.document.size);
    expect(readDocument(data, DEFAULT_LIMITS).issues).toBeUndefined();
  }

  while (session.undo()) position -= 1;
  expect(position).toBe(0);
  expect(session.document.toData()).toStrictEqual(states[0]);
  while (session.redo()) position += 1;
  expect(session.document.toData()).toStrictEqual(states.at(-1));
  // The sequence is only meaningful when it contains both outcomes.
  expect(rejected).toBeGreaterThan(10);
  expect(states.length).toBeGreaterThan(10);
});
