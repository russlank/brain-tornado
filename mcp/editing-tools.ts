import {
  ARROWS,
  markdownCodec,
  type BranchesData,
  type DocumentSnapshot,
  type SingleCommand,
} from '../src/headless.ts';
import type { DocumentFiles } from './document-files.ts';
import { described, file, id, optional } from './fields.ts';
import { findIdea } from './ids.ts';
import { outlineOf, pathTo } from './outline.ts';
import { defineTool, type Tool } from './tool.ts';

/** For the list of what was added. It gives the ids, but the assistant knows the rest. */
const MAX_LENGTH_ADDED = 1_500;
const ALL_OR_NONE = 'Does all entries in their order, or none.';

const text = { type: 'string' } as const;
const index = {
  type: 'integer',
  minimum: 0,
  optional: true,
} as const;

/** Every edit is a command of the document engine, which checks it. */
export function editingTools(files: DocumentFiles): readonly Tool[] {
  return [
    defineTool({
      name: 'add_ideas',
      title: 'Add ideas',
      description: 'Adds one or more ideas, also with ideas below them, in one step.',
      effect: 'adds',
      fields: {
        file,
        parent_id: described(id, 'Where the new ideas come.'),
        ideas: {
          type: 'string',
          description:
            'A nested Markdown list of titles, with notes as block quotes ' +
            'inside the item. Example: "- Goals\\n  > Why we do it\\n  - First goal\\n- Risks"',
        },
        index: described(index, 'Position, from 0. By default the last.'),
      },
      run({ file, parent_id, ideas, index }) {
        const { branches, warnings } = readIdeas(ideas);
        const { document, created } = files.edit(file, [
          (document) => ({
            type: 'insert-branches',
            parentId: findIdea(document, parent_id).id,
            branches,
            ...(index !== undefined && { index }),
          }),
        ]);
        const { text, missing } = outlineOf(document, created, { maxLength: MAX_LENGTH_ADDED });
        const count = Object.keys(branches.nodes).length;
        const more = missing > 0 ? [`${missing} more ideas were added and are not shown.`] : [];
        return [`Added ${countOf(count, 'idea')}:`, text, ...more, ...warnings].join('\n');
      },
    }),
    defineTool({
      name: 'change_ideas',
      title: 'Change or move ideas',
      description: `Changes titles and notes, and moves ideas with everything below them. ${ALL_OR_NONE}`,
      effect: 'changes',
      fields: {
        file,
        changes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id,
              title: optional(described(text, 'The new title, as plain text.')),
              notes: optional(described(text, 'Replace all old notes. Empty to remove them.')),
              add_to_notes: optional(described(text, 'A new paragraph after the old notes.')),
              parent_id: optional(described(id, 'The new parent.')),
              index: described(
                index,
                'Position afterwards, from 0. By default the last of a new parent.',
              ),
            },
          },
        },
      },
      run({ file, changes }) {
        const edits = changes.map((change) => (document: DocumentSnapshot) => ({
          type: 'batch' as const,
          commands: commandsFor(document, change),
        }));
        const { document, changed } = files.edit(file, edits);
        if (!changed) return 'It was like this already.';
        const ids = new Set(changes.map(({ id }) => findIdea(document, id).id));
        const [only] = ids;
        if (ids.size === 1 && only !== undefined) return `Changed: ${pathTo(document, only)}`;
        return `Changed ${countOf(ids.size, 'idea')}.`;
      },
    }),
    defineTool({
      name: 'delete_ideas',
      title: 'Delete ideas',
      description: 'Deletes ideas with everything below them, all in one step.',
      effect: 'changes',
      fields: {
        file,
        ids: { type: 'array', description: 'The ids of the ideas.', items: { type: 'string' } },
      },
      run({ file, ids }) {
        const deleted: string[] = [];
        files.edit(file, [
          (document) => {
            // An idea below another one of the list goes away together with it.
            const top = document.topmostOf(ids.map((id) => findIdea(document, id).id));
            for (const id of top) {
              const below = document.descendantsOf(id).length;
              deleted.push(`Deleted: ${pathTo(document, id)}. Ideas below it: ${below}`);
            }
            return {
              type: 'batch',
              commands: top.map((nodeId) => ({ type: 'delete-branch', nodeId })),
            };
          },
        ]);
        return deleted.join('\n');
      },
    }),
    defineTool({
      name: 'connect_ideas',
      title: 'Connect ideas',
      description:
        'Adds or changes references: lines between ideas in different branches. Only for important ' +
        `ones, because many lines are hard to read. ${ALL_OR_NONE}`,
      effect: 'changes',
      fields: {
        file,
        references: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              from_id: id,
              to_id: id,
              arrows: {
                type: 'string',
                enum: ARROWS,
                optional: true,
                description: 'By default as before, or end.',
              },
              label: optional(
                described(text, 'A few words. By default as before. Empty for none.'),
              ),
            },
          },
        },
      },
      run({ file, references }) {
        const { changed } = files.edit(
          file,
          references.map(({ from_id, to_id, arrows, label }) => (document) => {
            const { fromId, toId, known } = pairOf(document, from_id, to_id);
            return {
              type: 'set-reference',
              fromId,
              toId,
              arrows: arrows ?? known?.arrows ?? 'end',
              ...(label !== undefined && { label }),
            };
          }),
        );
        if (!changed) return 'It was like this already.';
        return `Connected ${countOf(references.length, 'pair')}.`;
      },
    }),
    defineTool({
      name: 'disconnect_ideas',
      title: 'Disconnect ideas',
      description: `Removes references between ideas, whichever way they lead. ${ALL_OR_NONE}`,
      effect: 'changes',
      fields: {
        file,
        references: {
          type: 'array',
          items: { type: 'object', properties: { from_id: id, to_id: id } },
        },
      },
      run({ file, references }) {
        files.edit(
          file,
          references.map(({ from_id, to_id }) => (document) => {
            const { fromId, toId, known } = pairOf(document, from_id, to_id);
            if (!known) throw new Error(`There is no reference between ${from_id} and ${to_id}.`);
            return { type: 'remove-reference', fromId, toId };
          }),
        );
        return `Disconnected ${countOf(references.length, 'pair')}.`;
      },
    }),
  ];
}

interface Change {
  readonly id: string;
  readonly title: string | undefined;
  readonly notes: string | undefined;
  readonly add_to_notes: string | undefined;
  readonly parent_id: string | undefined;
  readonly index: number | undefined;
}

function commandsFor(
  document: DocumentSnapshot,
  { id, title, notes, add_to_notes: addition, parent_id, index }: Change,
): readonly SingleCommand[] {
  const idea = findIdea(document, id);
  const nodeId = idea.id;
  if (notes !== undefined && addition !== undefined) {
    throw new Error('Give either notes, which replace the old ones, or add_to_notes.');
  }
  const newNotes = addition === undefined ? notes : withParagraph(idea.notes, addition);
  const commands: SingleCommand[] = [];
  if (title !== undefined || newNotes !== undefined) {
    const changes = {
      ...(title !== undefined && { title }),
      ...(newNotes !== undefined && { notes: newNotes === '' ? null : newNotes }),
    };
    commands.push({ type: 'update-node', nodeId, changes });
  }
  if (parent_id !== undefined) {
    const parentId = findIdea(document, parent_id).id;
    const place = index !== undefined && { index };
    commands.push({ type: 'move-branch', nodeId, parentId, ...place });
  } else if (index !== undefined) commands.push({ type: 'reorder', nodeId, index });
  if (commands.length === 0) throw new Error(`There is nothing to change for the id ${id}.`);
  return commands;
}

function withParagraph(notes = '', paragraph: string): string {
  if (paragraph.trim() === '') return notes;
  return notes.trim() === '' ? paragraph : `${notes.trimEnd()}\n\n${paragraph}`;
}

function pairOf(document: DocumentSnapshot, from: string, to: string) {
  const fromId = findIdea(document, from).id;
  const toId = findIdea(document, to).id;
  return { fromId, toId, known: document.referenceBetween(fromId, toId) };
}

function countOf(count: number, what: string): string {
  return `${count} ${what}${count === 1 ? '' : 's'}`;
}

/** Reads Markdown as branches: the items of a list, or a heading with everything below it. */
function readIdeas(markdown: string): {
  readonly branches: BranchesData;
  readonly warnings: readonly string[];
} {
  const result = markdownCodec.decode(markdown);
  if (!result.ok) throw new Error(result.diagnostics.map(({ message }) => message).join(' '));
  const { rootId, nodes } = result.document.toData();
  const { [rootId]: root, ...others } = nodes;
  const hasHeading = !result.diagnostics.some(({ code }) => code === 'no-title');
  const warnings = result.diagnostics
    .filter(({ code }) => code !== 'no-title')
    .map(({ message }) => `Note: ${message}`);
  if (hasHeading) return { branches: { rootIds: [rootId], nodes }, warnings };
  if (!root || root.children.length === 0 || root.notes) {
    throw new Error('Write the ideas as a Markdown list, with nothing before or after it.');
  }
  return { branches: { rootIds: root.children, nodes: others }, warnings };
}
