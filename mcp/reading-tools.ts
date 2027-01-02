import {
  findItems,
  ideasOf,
  readQuery,
  type DocumentSnapshot,
  type NodeId,
} from '../src/headless.ts';
import type { DocumentFiles } from './document-files.ts';
import { described, file, id, optional } from './fields.ts';
import { findIdea, shortIdsOf } from './ids.ts';
import { outlineOf, pathTo } from './outline.ts';
import { defineTool, type Tool } from './tool.ts';

const MAX_FOUND = 100;
const NOTHING = 'Nothing was found.';
/** The same in the application, so that people and assistants can tell each other what to look for. */
const QUERY_RULES =
  'All parts must match: word, "some words", #tag, #one|#other for either, /regular expression/. A - excludes: #garden -#done';

export function readingTools(files: DocumentFiles): readonly Tool[] {
  return [
    defineTool({
      name: 'read_ideas',
      title: 'Read ideas',
      description:
        'Shows the tree of ideas, or one branch, as a list with ids. For a large tree, begin with a ' +
        'depth of 2 or with a filter.',
      effect: 'reads',
      fields: {
        file,
        id: optional(described(id, 'Top of the branch. By default the whole tree.')),
        depth: {
          type: 'integer',
          minimum: 0,
          optional: true,
          description: 'Levels below the top. By default all that fit.',
        },
        notes: {
          type: 'boolean',
          optional: true,
          description: 'Show the text of the notes, and not only which ideas have some.',
        },
        filter: {
          type: 'string',
          optional: true,
          description: `Show only the ideas that match, and those above them. ${QUERY_RULES}`,
        },
      },
      run({ file, id, depth, notes, filter }) {
        const document = files.read(file);
        const top = id === undefined ? document.rootId : findIdea(document, id).id;
        const found = filter === undefined ? undefined : findBelow(document, top, filter);
        if (found?.size === 0) return NOTHING;
        const options = { depth, withNotes: notes, found };
        const { text, missing, isCut } = outlineOf(document, [top], options);
        const what = found ? 'matches' : 'ideas';
        if (isCut) {
          const less = `one branch by its id, ${notes ? 'without notes, ' : ''}or with a filter`;
          return `${text}\n${missing} more ${what} do not fit into an answer. Read less: ${less}.`;
        }
        return found && missing > 0 ? `${text}\n${missing} more ${what} are deeper.` : text;
      },
    }),
    defineTool({
      name: 'find_ideas',
      title: 'Find ideas',
      description:
        'Lists the ideas whose title, notes or references match, with their place in the tree. To ' +
        'see the notes, use the filter of read_ideas.',
      effect: 'reads',
      fields: {
        file,
        text: { type: 'string', description: QUERY_RULES },
        notes: {
          type: 'boolean',
          optional: true,
          description: 'Search the notes, too. By default true.',
        },
      },
      run({ file, text, notes }) {
        const document = files.read(file);
        const ids = [...find(document, text, notes)];
        if (ids.length === 0) return NOTHING;
        const shortId = shortIdsOf(document);
        const lines = ids
          .slice(0, MAX_FOUND)
          .map((id) => `- ${pathTo(document, id)} (id: ${shortId(id)})`);
        if (ids.length > MAX_FOUND) lines.push(`${ids.length - MAX_FOUND} more are not shown.`);
        return lines.join('\n');
      },
    }),
  ];
}

function findBelow(document: DocumentSnapshot, top: NodeId, filter: string): ReadonlySet<NodeId> {
  const found = find(document, filter);
  return new Set([top, ...document.descendantsOf(top)].filter((id) => found.has(id)));
}

function find(document: DocumentSnapshot, text: string, notes = true): ReadonlySet<NodeId> {
  const query = readQuery(text);
  if (query.problem !== undefined) throw new Error(query.problem);
  return ideasOf(findItems(document, query, { notes }));
}
