import {
  findItems,
  ideasOf,
  markdownCodec,
  readQuery,
  type BranchesData,
  type DocumentSnapshot,
  type IdeaNode,
  type NodeId,
} from '../src/headless.ts';
import type { DocumentFiles } from './document-files.ts';
import { outlineOf } from './outline.ts';
import { defineTool, type Tool } from './tool.ts';

const MAX_FOUND = 100;

const file = {
  type: 'string',
  description: 'Path of the .braintornado file, complete or from the open folder.',
} as const;
const id = { type: 'string', description: 'The id of the idea, from read_ideas.' } as const;
const notesToo = {
  type: 'boolean',
  optional: true,
  description: 'Also look into the notes. By default true.',
} as const;
/** The same in the application, so that people and assistants can tell each other what to look for. */
const QUERY_RULES =
  'All parts must match: words, "several words", #tag for exactly this tag, /expression/ for a ' +
  'regular expression. A - before a part excludes it, as in: #garden -#done';
const index = {
  type: 'integer',
  minimum: 0,
  optional: true,
  description: 'Position among the children of the parent afterwards, from 0. By default the last.',
} as const;

/** What an assistant can do. Every edit is a command of the document engine, which checks it. */
export function toolsFor(files: DocumentFiles): readonly Tool[] {
  return [
    defineTool({
      name: 'read_ideas',
      title: 'Read ideas',
      description:
        'Shows the tree of ideas, or one branch, as an indented list with the id of each idea.',
      effect: 'reads',
      fields: {
        file,
        id: { ...id, optional: true, description: 'Top of the branch. By default the whole tree.' },
        depth: {
          type: 'integer',
          minimum: 0,
          optional: true,
          description: 'How many levels below the top to show. By default all.',
        },
        notes: {
          type: 'boolean',
          optional: true,
          description: 'Show the text of the notes too. By default only which ideas have some.',
        },
        filter: {
          type: 'string',
          optional: true,
          description: `Show only the ideas that match, and those above them. ${QUERY_RULES}`,
        },
      },
      run({ file, id, depth, notes, filter }) {
        const document = files.read(file);
        const top = id ?? document.rootId;
        nodeOf(document, top);
        const found = filter === undefined ? undefined : find(document, filter);
        return outlineOf(document, top, { depth, withNotes: notes, found });
      },
    }),
    defineTool({
      name: 'find_ideas',
      title: 'Find ideas',
      description:
        'Lists the ideas whose title or notes match, and both ideas of a reference whose label does.',
      effect: 'reads',
      fields: { file, text: { type: 'string', description: QUERY_RULES }, notes: notesToo },
      run({ file, text, notes }) {
        const document = files.read(file);
        const ids = [...find(document, text, notes)];
        if (ids.length === 0) return 'Nothing was found.';
        const lines = ids.slice(0, MAX_FOUND).map((id) => `- ${pathTo(document, id)} (id: ${id})`);
        if (ids.length > MAX_FOUND) lines.push(`${ids.length - MAX_FOUND} more are not shown.`);
        return lines.join('\n');
      },
    }),
    defineTool({
      name: 'add_ideas',
      title: 'Add ideas',
      description: 'Adds one or more ideas, also with ideas below them, in one step.',
      effect: 'adds',
      fields: {
        file,
        parent_id: { ...id, description: 'The id of the idea under which the new ones come.' },
        ideas: {
          type: 'string',
          description:
            'A nested Markdown list. Each item is the title of an idea. Notes are a block quote ' +
            'inside the item. Example: "- Goals\\n  > Why we do it\\n  - First goal\\n- Risks"',
        },
        index,
      },
      run({ file, parent_id, ideas, index }) {
        const { branches, warnings } = readIdeas(ideas);
        const { document, created } = files.edit(file, () => ({
          type: 'insert-branches',
          parentId: parent_id,
          branches,
          ...(index !== undefined && { index }),
        }));
        const added = created.map((id) => outlineOf(document, id, {}));
        return ['Added:', ...added, ...warnings].join('\n');
      },
    }),
    defineTool({
      name: 'change_idea',
      title: 'Change an idea',
      description: 'Changes the title or the notes of an idea, or both.',
      effect: 'changes',
      fields: {
        file,
        id,
        title: { type: 'string', optional: true, description: 'The new title, as plain text.' },
        notes: {
          type: 'string',
          optional: true,
          description: 'The new notes, which replace all old ones. Empty to remove them.',
        },
      },
      run({ file, id, title, notes }) {
        if (title === undefined && notes === undefined) throw new Error('Give a title or notes.');
        const { document, changed } = files.edit(file, () => ({
          type: 'update-node',
          nodeId: id,
          changes: {
            ...(title !== undefined && { title }),
            ...(notes !== undefined && { notes: notes === '' ? null : notes }),
          },
        }));
        return `${changed ? 'Changed' : 'It was like this already'}: ${pathTo(document, id)}`;
      },
    }),
    defineTool({
      name: 'move_idea',
      title: 'Move an idea',
      description: 'Moves an idea with everything below it to another parent or position.',
      effect: 'changes',
      fields: { file, id, parent_id: { ...id, description: 'The id of the new parent.' }, index },
      run({ file, id, parent_id, index }) {
        const { document, changed } = files.edit(file, () => ({
          type: 'move-branch',
          nodeId: id,
          parentId: parent_id,
          ...(index !== undefined && { index }),
        }));
        return `${changed ? 'Moved' : 'It was there already'}: ${pathTo(document, id)}`;
      },
    }),
    defineTool({
      name: 'delete_idea',
      title: 'Delete an idea',
      description: 'Deletes an idea with everything below it.',
      effect: 'changes',
      fields: { file, id },
      run({ file, id }) {
        let deleted = '';
        files.edit(file, (document) => {
          const below = document.descendantsOf(nodeOf(document, id).id).length;
          deleted = `${pathTo(document, id)}. Ideas below it: ${below}`;
          return { type: 'delete-branch', nodeId: id };
        });
        return `Deleted: ${deleted}`;
      },
    }),
  ];
}

function find(document: DocumentSnapshot, text: string, notes = true): ReadonlySet<NodeId> {
  const query = readQuery(text);
  if (query.problem !== undefined) throw new Error(query.problem);
  return ideasOf(findItems(document, query, { notes }));
}

function nodeOf(document: DocumentSnapshot, id: NodeId): IdeaNode {
  const node = document.get(id);
  if (!node) throw new Error(`There is no idea with the id ${id}. Read the ideas again.`);
  return node;
}

/** The titles from the root to an idea. */
function pathTo(document: DocumentSnapshot, id: NodeId): string {
  const ids = [...document.ancestorsOf(id).reverse(), id];
  return ids.map((id) => JSON.stringify(nodeOf(document, id).title)).join(' > ');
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
