import type { Arrows, DocumentData, IdeaNode } from '../core/index.ts';

type Outline = readonly [title: string, ...children: Outline[]];

const SAMPLE: Outline = [
  'Community garden',
  [
    'Find a place',
    ['Ask the city about unused land'],
    ['Sun for at least six hours a day'],
    ['Water connection nearby'],
  ],
  [
    'People',
    ['Invite the neighborhood', ['Poster at the library'], ['Evening meeting in March']],
    ['Share the work', ['Watering plan for the summer'], ['One contact person for each bed']],
  ],
  [
    'What to grow',
    ['Vegetables', ['Tomatoes'], ['Beans'], ['Pumpkins']],
    ['Herbs'],
    ['Flowers for bees'],
  ],
  ['Money', ['Tools: buy used or borrow'], ['Apply for a grant'], ['Small yearly fee']],
];

const REFERENCES: readonly (readonly [from: string, to: string, Arrows, label?: string])[] = [
  ['Watering plan for the summer', 'Water connection nearby', 'end', 'needs'],
  ['Flowers for bees', 'Apply for a grant', 'none'],
];

/** The document that is opened from the help. */
export function createSampleDocument(): DocumentData {
  const nodes: Record<string, IdeaNode> = {};
  const add = ([title, ...children]: Outline): string => {
    const id = `sample-${Object.keys(nodes).length + 1}`;
    nodes[id] = { id, title, children: [] };
    nodes[id] = { id, title, children: children.map(add) };
    return id;
  };
  const rootId = add(SAMPLE);
  const idOf = (title: string) => Object.values(nodes).find((node) => node.title === title)?.id;
  for (const [from, to, arrows, label] of REFERENCES) {
    const [fromId, toId] = [idOf(from), idOf(to)];
    const node = nodes[fromId ?? ''];
    if (node && toId)
      nodes[node.id] = { ...node, references: [{ toId, arrows, ...(label && { label }) }] };
  }
  return { documentId: 'sample', rootId, nodes };
}
