import { createSession, displayTitle, type DocumentSnapshot } from '../core/index.ts';
import { Editor } from '../editor/index.ts';
import './app.css';
import { connectActionButtons } from './action-buttons.ts';
import { attachArrowKeys, goToArea, type Area } from './arrow-keys.ts';
import { connectCommands, describeCommand, keysOf, type Command } from './commands.ts';
import { AutoSave } from './auto-save.ts';
import { DetailsPanel } from './details-panel.ts';
import { createEmptyDocument, DocumentFiles } from './document-files.ts';
import { attachFileDrop } from './file-drop.ts';
import { FindBar } from './find-bar.ts';
import { fillHelp } from './help-dialog.ts';
import { addIcons, setIcon } from './icons.ts';
import { showIdentity } from './identity.ts';
import { NotesPanel } from './notes-panel.ts';
import { readPreferences, storePreferences, THEMES, type Preferences } from './preferences.ts';
import { QuestionDialog } from './question-dialog.ts';
import { RecoveryStore } from './recovery-store.ts';
import { Recovery } from './recovery.ts';
import { followScreenKeyboard } from './screen-keyboard.ts';
import { SmallScreen } from './small-screen.ts';
import { StatusBar } from './status-bar.ts';
import { Updates } from './updates.ts';

/** What an installed application is started with; not all browsers have it. */
type LaunchingWindow = Window & {
  readonly launchQueue?: {
    setConsumer(consumer: (launch: { files: readonly FileSystemFileHandle[] }) => void): void;
  };
};

let preferences = readPreferences();
// First, so that the page appears in the right colors.
applyTheme();
const toolbar = element('#toolbar', HTMLElement);
const viewBar = element('#view-bar', HTMLElement);
const smallScreen = new SmallScreen({
  toolbar,
  viewBar,
  statusBar: element('#status-bar', HTMLElement),
});
followScreenKeyboard();

const opened = createSession(createEmptyDocument());
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const status = element('#status', HTMLElement);
const showMessage = (message: string) => (status.textContent = message);
const showError = (error: { readonly message: string }) => showMessage(error.message);
session.subscribe(() => showMessage(''));

const editor = new Editor(element('#workspace', HTMLElement), session, {
  onRejected: showError,
  onShowNotes: () => notesPanel.open(),
  map: preferences.map,
});
addIcons(document);
connectActionButtons(document, editor);

const notesPanel = new NotesPanel(
  {
    panel: element('#notes-panel', HTMLElement),
    field: element('#notes', HTMLTextAreaElement),
    toggles: document.querySelectorAll<HTMLElement>('[data-command="notes"]'),
  },
  editor,
  showError,
  () => recovery?.schedule(),
);
onClick('#notes-close', () => notesPanel.close());

const findBar = new FindBar(
  {
    bar: element('#find-bar', HTMLElement),
    field: element('#find', HTMLInputElement),
    result: element('#find-result', HTMLElement),
  },
  editor,
);
onClick('#find-close', () => findBar.close());

const unsavedDialog = new QuestionDialog(element('#unsaved', HTMLDialogElement), [
  'save',
  'discard',
]);
const commitText = () => editor.commitText() && notesPanel.commit();
const commitNotes = () => notesPanel.commit();
const files = new DocumentFiles(editor, unsavedDialog, commitText, commitNotes, showMessage, () => {
  showDocumentState();
  recovery?.update();
});
const autoSave = new AutoSave(
  {
    menu: element('#auto-save', HTMLElement),
    toggle: element('#toggle-auto-save', HTMLButtonElement),
    interval: element('#auto-save-interval', HTMLSelectElement),
    explanation: element('#auto-save-explanation', HTMLElement),
  },
  files,
  preferences.autoSave,
  (seconds) => {
    changePreferences({ autoSave: seconds });
    showDocumentState();
  },
);
attachFileDrop(element('#drop-hint', HTMLElement), {
  onFile: (file, handle) => void files.open(file, handle),
  onRefused: showMessage,
});
// A file that the user has opened on the device with the installed application.
(window as LaunchingWindow).launchQueue?.setConsumer(({ files: [handle] }) => {
  if (handle) void files.openHandle(handle);
});
onExportClick('#export-markdown', () => files.exportMarkdown());
onExportClick('#export-svg', () => files.exportSvg({ includeCollapsed: false }));
onExportClick('#export-svg-all', () => files.exportSvg({ includeCollapsed: true }));

onClick('#dismiss', () => {
  showMessage('');
  editor.focus();
});

const recoveryStore = RecoveryStore.open();
const recovery =
  recoveryStore &&
  new Recovery(recoveryStore, session, unsavedWork, {
    onUpdate: () => detailsPanel.update(),
    onFailure: (hasOlderCopy) =>
      showMessage(
        hasOlderCopy
          ? 'The latest changes cannot be recovered after a crash, because the document has become too large. Save it.'
          : 'The document is too large to be recovered after a crash. Save it regularly.',
      ),
  });

new StatusBar(
  {
    path: element('#path', HTMLElement),
    facts: element('#facts', HTMLElement),
    zoom: element('#zoom', HTMLElement),
  },
  editor,
);
const detailsPanel = new DetailsPanel(
  element('#details', HTMLElement),
  element('#details-list', HTMLElement),
  editor,
  () => [
    ['File', files.description],
    ['Auto-save', autoSave.description],
    ['Recovery copy', recovery?.description ?? 'Not possible in this browser or at this address'],
  ],
);

const helpDialog = element('#help', HTMLDialogElement);
onClick('#sample', () => {
  helpDialog.close();
  void files.createSample();
});

const topBar = element('#top-bar', HTMLElement);
const editBar = element('#edit-bar', HTMLElement);
const exportMenu = element('#export-menu', HTMLElement);
for (const bar of [topBar, toolbar, viewBar, editBar, exportMenu]) attachArrowKeys(bar);
const AREAS: readonly Area[] = [
  { element: element('#workspace', HTMLElement), focus: () => editor.focus() },
  { element: element('#find-bar', HTMLElement), focus: () => findBar.open() },
  { element: element('#notes-panel', HTMLElement), focus: () => notesPanel.open() },
  ...[viewBar, editBar, topBar, toolbar].map((bar) => ({
    element: bar,
    focus: () => focusStopOf(bar),
  })),
];

/** Everything that the application adds to the actions of the editor, with its keys. */
const COMMANDS = {
  new: {
    label: 'New document',
    keys: [{ key: 'n', alt: true }],
    run: () => void files.createNew(),
  },
  open: {
    label: 'Open a file',
    keys: [{ key: 'o', mod: true }],
    run: () => void files.chooseAndOpen(),
  },
  save: { label: 'Save', keys: [{ key: 's', mod: true }], run: () => void files.save() },
  'save-as': {
    label: 'Save as',
    keys: [{ key: 's', mod: true, shift: true }],
    run: () => void files.saveAs(),
  },
  'auto-save': {
    label: 'Auto-save',
    keys: [{ key: 'a', alt: true }],
    run: () => element('#toggle-auto-save', HTMLButtonElement).click(),
  },
  export: {
    label: 'Export',
    keys: [{ key: 'e', mod: true }],
    run: () => element('#export', HTMLButtonElement).click(),
  },
  find: { label: 'Find', keys: [{ key: 'f', mod: true }], run: () => findBar.open() },
  'find-next': {
    label: 'Next match',
    keys: [
      { key: 'F3', repeat: true },
      { key: 'g', mod: true, repeat: true },
    ],
    run: () => findBar.goTo(1),
  },
  'find-previous': {
    label: 'Previous match',
    keys: [
      { key: 'F3', shift: true, repeat: true },
      { key: 'g', mod: true, shift: true, repeat: true },
    ],
    run: () => findBar.goTo(-1),
  },
  // In the diagram, the action of the editor with the same keys comes first and only opens them.
  notes: {
    label: 'Show or hide notes',
    keys: [{ key: 'F2', shift: true }],
    run: () => notesPanel.toggle(),
  },
  map: { label: 'Show or hide the map', keys: [{ key: 'm', alt: true }], run: toggleMap },
  theme: { label: 'Change the theme', keys: [{ key: 't', alt: true }], run: nextTheme },
  details: {
    label: 'Document details',
    keys: [{ key: 'i', alt: true }],
    run: () => element('#show-details', HTMLButtonElement).click(),
  },
  'next-area': {
    label: 'Next area of the window',
    keys: [{ key: 'F6' }],
    run: () => goToArea(AREAS, 1),
  },
  'previous-area': {
    label: 'Previous area of the window',
    keys: [{ key: 'F6', shift: true }],
    run: () => goToArea(AREAS, -1),
  },
  help: {
    label: 'All shortcuts',
    keys: [{ key: 'F1' }, { key: '?' }, { key: '?', shift: true }],
    run: () => helpDialog.showModal(),
  },
} satisfies Record<string, Command>;
connectCommands(COMMANDS);
fillHelp(element('#help-list', HTMLElement), editor, COMMANDS);
showIdentity(element('#identity', HTMLAnchorElement));

const updateStatus = element('#update-status', HTMLElement);
const updates = new Updates((version) => {
  updateStatus.textContent = `Version ${version} is ready.`;
});
// The browser asks before it leaves unsaved work.
onClick('#update-reload', () => location.reload());
onClick('#update-close', () => {
  updateStatus.textContent = '';
  editor.focus();
});
onClick('#check-update', () => void checkForUpdate());
// These buttons open their popover by themselves.
element('#toggle-auto-save', HTMLButtonElement).title = describeCommand(COMMANDS['auto-save']);
element('#export', HTMLButtonElement).title = describeCommand(COMMANDS.export);
element('#show-details', HTMLButtonElement).title = describeCommand(COMMANDS.details);
showPreferences();

window.addEventListener('beforeunload', (event) => {
  if (!commitText() || session.hasUnsavedChanges) event.preventDefault();
});

session.subscribe(showDocumentState);
showDocumentState();
editor.focus();

const recoveryDialog = new QuestionDialog(element('#recovery', HTMLDialogElement), [
  'restore',
  'discard',
]);
void recovery?.offer(async (title, storedAt) => {
  // Restoring would replace what the user has begun meanwhile. The question comes at the next start.
  const isTyping = document.activeElement instanceof HTMLTextAreaElement;
  if (isTyping || session.revision > 0) return 'cancel';
  const name = displayTitle(title);
  element('#recovery-question', HTMLElement).textContent =
    `“${name}” has unsaved changes from ${storedAt.toLocaleString()}. Restore them?`;
  return recoveryDialog.ask();
});

/** The document with the notes that are being typed, unless all of it is saved. */
function unsavedWork(): DocumentSnapshot | undefined {
  const document = notesPanel.documentWithDraft;
  return session.hasUnsavedChanges || document !== session.document ? document : undefined;
}

function showDocumentState(): void {
  const title = displayTitle(session.document.get(session.document.rootId)?.title);
  const isUnsaved = session.hasUnsavedChanges;
  document.title = `${isUnsaved ? '• ' : ''}${title} – BrainTornado`;
  const state = element('#document-state', HTMLElement);
  state.hidden = !isUnsaved;
  state.textContent = autoSave.isWaiting ? 'Unsaved changes, save once' : 'Unsaved changes';
}

async function checkForUpdate(): Promise<void> {
  const result = element('#check-result', HTMLElement);
  result.textContent = 'Asking the server …';
  const texts = {
    current: 'This is the newest version.',
    ready: 'A newer version is ready. Load the page again to use it.',
    unknown: 'No answer. Try again later.',
  };
  result.textContent = texts[await updates.check()];
}

function nextTheme(): void {
  const next = THEMES[(THEMES.indexOf(preferences.theme) + 1) % THEMES.length];
  changePreferences({ theme: next ?? 'system' });
}

function toggleMap(): void {
  changePreferences({ map: !preferences.map });
}

function changePreferences(changes: Partial<Preferences>): void {
  preferences = { ...preferences, ...changes };
  storePreferences(preferences);
  applyTheme();
  editor.setMapShown(preferences.map);
  showPreferences();
}

function applyTheme(): void {
  document.documentElement.dataset['theme'] = preferences.theme;
}

function showPreferences(): void {
  const theme = element('#theme', HTMLButtonElement);
  theme.setAttribute('aria-label', `Theme: ${preferences.theme}`);
  theme.title = `Theme: ${preferences.theme} (${keysOf(COMMANDS.theme)[0]})`;
  setIcon(theme, `theme-${preferences.theme}`);
  const map = element('#toggle-map', HTMLButtonElement);
  map.setAttribute('aria-pressed', String(preferences.map));
}

/** A toolbar has one button that the Tab key reaches. */
function focusStopOf(bar: HTMLElement): void {
  bar.querySelector<HTMLElement>('button[tabindex="0"]')?.focus();
}

function onExportClick(selector: string, action: () => void): void {
  onClick(selector, () => {
    exportMenu.hidePopover();
    smallScreen.closeMenu();
    action();
  });
}

function onClick(selector: string, action: () => void): void {
  element(selector, HTMLButtonElement).addEventListener('click', action);
}

function element<T extends Element>(selector: string, type: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`Missing element: ${selector}`);
  return found;
}
