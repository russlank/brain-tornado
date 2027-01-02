import { createDocument, createSession } from '../../src/core/index.ts';
import { DEFAULT_KEYS, Editor } from '../../src/editor/index.ts';
import {
  addIcons,
  attachArrowKeys,
  connectActionButtons,
  connectCommands,
  describeCommand,
  ExportMenu,
  fillHelp,
  FindBar,
  NotesPanel,
  StatusBar,
  type Command,
} from '../../src/ui/index.ts';
// After the style of the parts above, because it replaces their colors.
import './style.css';
import type { ToHost, ToWebview } from '../messages.ts';
import { TextLink } from './text-link.ts';

/** Notes become a part of the file after a pause like this, or as soon as the field is left. */
const NOTES_PAUSE = 1000;

const vscode = acquireVsCodeApi();
const send = (message: ToHost) => vscode.postMessage(message);
const warn = ({ message }: { readonly message: string }) => send({ type: 'warn', message });

const opened = createSession(createDocument(''));
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const editor = new Editor(element('#workspace', HTMLElement), session, {
  // VS Code has the history, because the file can also be changed elsewhere.
  keys: DEFAULT_KEYS.filter(({ action }) => action !== 'undo' && action !== 'redo'),
  fontFamily: 'system-ui, sans-serif',
  onRejected: warn,
  onMessage: (message) => warn({ message }),
  onShowNotes: () => notes.open(),
  onChooseTag: (tag) => findBar.filterByTag(tag),
});
let notesTimer: number | undefined;
const notes: NotesPanel = new NotesPanel(
  {
    panel: element('#notes-panel', HTMLElement),
    field: element('#notes', HTMLTextAreaElement),
    toggles: [element('#toggle-notes', HTMLButtonElement)],
  },
  editor,
  warn,
  () => {
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => notes.commit(), NOTES_PAUSE);
  },
);
element('#notes-close', HTMLButtonElement).addEventListener('click', () => notes.close());
const findBar: FindBar = new FindBar(
  {
    bar: element('#find-bar', HTMLElement),
    field: element('#find', HTMLInputElement),
    tags: element('#find-tags', HTMLDataListElement),
    result: element('#find-result', HTMLElement),
    notes: element('#find-notes', HTMLButtonElement),
    filter: element('#find-filter', HTMLButtonElement),
  },
  editor,
);
element('#find-close', HTMLButtonElement).addEventListener('click', () => findBar.close());
new StatusBar(
  {
    path: element('#path', HTMLElement),
    facts: element('#facts', HTMLElement),
    zoom: element('#zoom', HTMLElement),
  },
  editor,
);
const commitText = () => editor.commitText() && notes.commit();
const exportMenu = element('#export-menu', HTMLElement);
const exportButton = element('#export', HTMLButtonElement);
new ExportMenu(exportMenu, editor, {
  commitText,
  onExport: ({ text, extension }) => send({ type: 'export', text, extension }),
  onMessage: (message) => {
    if (message !== '') warn({ message });
  },
});
addIcons(document);
connectActionButtons(document, editor);
for (const id of ['#toolbar', '#view-bar', '#export-menu']) {
  attachArrowKeys(element(id, HTMLElement));
}

/** The same keys as in the application. F1 is missing, because it opens the commands of VS Code. */
const COMMANDS = {
  save: {
    label: 'Save',
    keys: [{ key: 's', mod: true }],
    run: () => {
      // First the text that is being typed; VS Code would save without it.
      if (!commitText()) return;
      link.sendEdits();
      send({ type: 'save' });
    },
  },
  export: { label: 'Export', keys: [{ key: 'e', mod: true }], run: () => exportButton.click() },
  ...findBar.commands,
  notes: {
    label: 'Show or hide notes',
    keys: [{ key: 'F2', shift: true }],
    run: () => notes.toggle(),
  },
  map: {
    label: 'Show or hide the map',
    keys: [{ key: 'm', alt: true }],
    run: () => send({ type: 'show-map', isShown: !editor.isMapShown }),
  },
  help: {
    label: 'All shortcuts',
    keys: [{ key: '?' }, { key: '?', shift: true }],
    run: () => element('#help', HTMLDialogElement).showModal(),
  },
} satisfies Record<string, Command>;
/** Only for the help: VS Code sees these keys itself. */
const COMMANDS_OF_VSCODE = {
  undo: { label: 'Undo', keys: [{ key: 'z', mod: true }], run: () => undefined },
  redo: {
    label: 'Redo',
    keys: [
      { key: 'y', mod: true },
      { key: 'z', mod: true, shift: true },
    ],
    run: () => undefined,
  },
} satisfies Record<string, Command>;
exportButton.title = describeCommand(COMMANDS.export);
element('#find-filter', HTMLButtonElement).title = describeCommand(COMMANDS.filter);
fillHelp(element('#help-list', HTMLElement), editor, { ...COMMANDS_OF_VSCODE, ...COMMANDS });

const problem = element('#problem', HTMLElement);
// A damaged file must not be saved or exported as the diagram that was there before.
connectCommands(COMMANDS, () => problem.hasAttribute('hidden'));
const link = new TextLink(editor, {
  onEdit: (text) => send({ type: 'edit', text }),
  onProblem: (reason) => {
    element('#reason', HTMLElement).textContent = reason ?? '';
    problem.hidden = reason === undefined;
    // What is covered must not be reachable with the keyboard either.
    for (const part of document.querySelectorAll('header, main, footer')) {
      part.toggleAttribute('inert', reason !== undefined);
    }
  },
});
element('#open-as-text', HTMLButtonElement).addEventListener('click', () =>
  send({ type: 'open-as-text' }),
);
window.addEventListener('message', ({ data }: MessageEvent<ToWebview>) => {
  if (data.type === 'text') return link.receive(data.text, data.name);
  editor.setMapShown(data.isShown);
  element('#toggle-map', HTMLButtonElement).setAttribute('aria-pressed', String(data.isShown));
});

/** VS Code listens at the window and carries out its own commands, also for keys that we have used. */
document.addEventListener('keydown', (event) => {
  const isMod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  // While a text is typed, undo is about its letters.
  const isTextField =
    event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
  const isTextUndo = isMod && (key === 'z' || key === 'y') && isTextField;
  if (event.defaultPrevented || isTextUndo) event.stopPropagation();
});
window.addEventListener('focus', () => {
  if (document.activeElement === document.body) editor.focus();
});

send({ type: 'ready' });

function element<T extends Element>(selector: string, type: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`Missing element: ${selector}`);
  return found;
}
