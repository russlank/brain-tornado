import type { ActionName, Editor } from '../editor/index.ts';
import { keysOf, type Command } from './commands.ts';

type Group = 'Ideas' | 'References' | 'Move' | 'Select' | 'View';

/** Every action has a group; the compiler asks for one when an action is added. */
const GROUPS: Readonly<Record<ActionName, Group>> = {
  'add-child': 'Ideas',
  'add-sibling': 'Ideas',
  rename: 'Ideas',
  'show-notes': 'Ideas',
  duplicate: 'Ideas',
  delete: 'Ideas',
  refer: 'References',
  'change-arrows': 'References',
  'next-reference': 'References',
  undo: 'Ideas',
  redo: 'Ideas',
  'move-up': 'Move',
  'move-down': 'Move',
  'move-out': 'Move',
  'move-in': 'Move',
  'go-up': 'Select',
  'go-down': 'Select',
  'go-left': 'Select',
  'go-right': 'Select',
  'go-to-root': 'Select',
  'extend-up': 'Select',
  'extend-down': 'Select',
  'extend-left': 'Select',
  'extend-right': 'Select',
  'clear-selection': 'Select',
  'toggle-collapsed': 'View',
  'toggle-all-levels': 'View',
  'expand-level': 'View',
  'collapse-level': 'View',
  'expand-all': 'View',
  'collapse-all': 'View',
  'zoom-in': 'View',
  'zoom-out': 'View',
  'fit-to-view': 'View',
  'pan-left': 'View',
  'pan-right': 'View',
  'pan-up': 'View',
  'pan-down': 'View',
};

type Row = readonly [label: string, keys: readonly string[]];

/** Fills the help with the keys that are really in use, so that it cannot be out of date. */
export function fillHelp(
  container: Element,
  editor: Editor,
  commands: Readonly<Record<string, Command>>,
): void {
  const rowsOf = (group: Group): Row[] =>
    editor.shortcuts
      .filter(({ action }) => GROUPS[action] === group)
      .map(({ label, keys }) => [label, keys]);
  const mod = keysOf({ label: '', keys: [{ key: 'c', mod: true }], run: () => undefined })[0] ?? '';
  const clipboard = ['Cut', 'Copy', 'Paste as child'].map((label, i): Row => [
    label,
    [mod.replace(/C$/, 'XCV'[i] ?? '')],
  ]);
  const keysOfRename = editor.shortcuts.find(({ action }) => action === 'rename')?.keys ?? [];
  const touch = section('Touch screen', [
    ['Select', ['Tap']],
    ['Rename', ['Tap twice']],
    ['Edit a label', ['Tap the line twice']],
    ['Move the view', ['Drag with one finger']],
    ['Zoom', ['Two fingers']],
    ['Move a branch', ['Hold it, then drag']],
    ['Cancel that', ['Second finger']],
    ['Select several', ['Hold it, then release']],
    ['Read or edit notes', ['Tap the notes mark']],
    ['Show only ideas with a tag', ['Tap the tag below a title']],
  ]);
  const isTouch = matchMedia('(pointer: coarse)').matches;
  container.replaceChildren(
    ...(isTouch ? [touch] : []),
    section('Ideas', [...rowsOf('Ideas'), ...clipboard]),
    section('References', [...rowsOf('References'), ['Edit the label', keysOfRename]]),
    section('Move ideas', rowsOf('Move')),
    section('Select', rowsOf('Select')),
    section('View', rowsOf('View')),
    section(
      'Document and window',
      Object.values(commands).map((command) => [command.label, keysOf(command)]),
    ),
    section('What to type in a search', [
      ['Both words', ['summer plan']],
      ['These words together', ['"summer plan"']],
      ['A tag', ['#food']],
      ['One of the tags', ['#food|#garden']],
      ['Without a tag or word', ['-#done', '-plan']],
      ['Regular expressions', ['/plan|idea/', String.raw`/20\d\d/`]],
    ]),
    section('While typing a title', [
      ['Finish', ['Enter', 'Tab']],
      ['New line', ['Shift+Enter']],
      ['Cancel', ['Escape']],
    ]),
    section('Mouse', [
      ['Rename', ['Double-click']],
      ['Move a branch', ['Drag an idea']],
      ['Select several', ['Shift+click']],
      ['Select a reference', ['Click its line']],
      ['Edit its label', ['Double-click the line']],
      ['Pan', ['Drag the background', 'Wheel']],
      ['Zoom', ['Ctrl+wheel']],
      ['Read notes', ['Point at the notes mark']],
      ['Edit notes', ['Click the notes mark']],
      ['Show only ideas with a tag', ['Click the tag below a title']],
    ]),
    ...(isTouch ? [] : [touch]),
  );
}

function section(title: string, rows: readonly Row[]): HTMLElement {
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = title;
  const list = document.createElement('dl');
  for (const [label, keys] of rows) {
    const term = document.createElement('dt');
    term.textContent = label;
    const description = document.createElement('dd');
    for (const key of keys) {
      const element = document.createElement('kbd');
      element.textContent = key;
      description.append(element);
    }
    list.append(term, description);
  }
  section.append(heading, list);
  return section;
}
