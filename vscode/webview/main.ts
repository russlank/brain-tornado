import { createDocument, createSession } from '../../src/core/index.ts';
import { DEFAULT_KEYS, Editor } from '../../src/editor/index.ts';
import { addIcons, attachArrowKeys, connectActionButtons, NotesPanel } from '../../src/ui/index.ts';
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
  map: true,
  onRejected: warn,
  onShowNotes: () => notes.open(),
});
const toggleNotes = element('#toggle-notes', HTMLButtonElement);
let notesTimer: number | undefined;
const notes: NotesPanel = new NotesPanel(
  {
    panel: element('#notes-panel', HTMLElement),
    field: element('#notes', HTMLTextAreaElement),
    toggles: [toggleNotes],
  },
  editor,
  warn,
  () => {
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => notes.commit(), NOTES_PAUSE);
  },
);
toggleNotes.title = 'Show or hide notes (Shift+F2)';
toggleNotes.addEventListener('click', () => notes.toggle());
element('#notes-close', HTMLButtonElement).addEventListener('click', () => notes.close());
addIcons(document);
connectActionButtons(document, editor);
attachArrowKeys(element('#toolbar', HTMLElement));

const problem = element('#problem', HTMLElement);
const link = new TextLink(editor, {
  onEdit: (text) => send({ type: 'edit', text }),
  onProblem: (reason) => {
    element('#reason', HTMLElement).textContent = reason ?? '';
    problem.hidden = reason === undefined;
    // What is covered must not be reachable with the keyboard either.
    for (const part of document.querySelectorAll('header, main')) {
      part.toggleAttribute('inert', reason !== undefined);
    }
  },
});
element('#open-as-text', HTMLButtonElement).addEventListener('click', () =>
  send({ type: 'open-as-text' }),
);
window.addEventListener('message', ({ data }: MessageEvent<ToWebview>) => {
  link.receive(data.text, data.name);
});

/** VS Code listens at the window and carries out its own commands, also for keys that we have used. */
document.addEventListener('keydown', (event) => {
  const isMod = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  if (isMod && !event.shiftKey && !event.altKey && key === 's') {
    event.preventDefault();
    // First the text that is being typed; VS Code would save without it.
    if (editor.commitText() && notes.commit()) {
      link.sendEdits();
      send({ type: 'save' });
    }
  }
  // While a text is typed, undo is about its letters.
  const isTextUndo =
    isMod && (key === 'z' || key === 'y') && event.target instanceof HTMLTextAreaElement;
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
