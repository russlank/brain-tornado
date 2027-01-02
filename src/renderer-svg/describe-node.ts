import { displayTitle, tagsOf, type DocumentSnapshot, type NodeId } from '../core/index.ts';

const MAX_TITLES = 5;

/** Tells in words what the marks and lines at a node show; empty when there are none. */
export function describeNode(document: DocumentSnapshot, id: NodeId): string {
  const titles = { to: [] as string[], from: [] as string[], related: [] as string[] };
  for (const { fromId, toId, arrows, label } of document.referencesOf(id)) {
    const other = document.get(fromId === id ? toId : fromId);
    const list = arrows !== 'end' ? titles.related : fromId === id ? titles.to : titles.from;
    const title = displayTitle(other?.title);
    list.push(label === undefined ? title : `${title} (${label})`);
  }
  const node = document.get(id);
  const tags = tagsOf(node?.title, node?.notes).slice(tagsOf(node?.title).length);
  return [
    node?.notes ? 'Has notes' : '',
    listOf('Tags in the notes:', tags),
    listOf('Refers to', titles.to),
    listOf('Referred to by', titles.from),
    listOf('Related to', titles.related),
  ]
    .filter(Boolean)
    .join('. ');
}

function listOf(name: string, titles: readonly string[]): string {
  if (titles.length === 0) return '';
  const more = titles.length - MAX_TITLES;
  return `${name} ${titles.slice(0, MAX_TITLES).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}
