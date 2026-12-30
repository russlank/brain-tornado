import { createSession } from '../core/index.ts';
import { Editor } from '../editor/index.ts';
import './app.css';
import { connectActionButtons } from './action-buttons.ts';
import { DocumentFiles } from './document-files.ts';
import { NotesPanel } from './notes-panel.ts';
import { QuestionDialog } from './question-dialog.ts';
import { RecoveryStore } from './recovery-store.ts';
import { Recovery } from './recovery.ts';
import { createSampleDocument } from './sample-document.ts';
import { SearchBox } from './search-box.ts';

const ZOOM_STEP = 1.25;

const opened = createSession(createSampleDocument());
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const status = element('#status', HTMLElement);
const showMessage = (message: string) => (status.textContent = message);
const showError = (error: { readonly message: string }) => showMessage(error.message);
session.subscribe(() => showMessage(''));

const editor = new Editor(element('#workspace', HTMLElement), session, { onRejected: showError });
connectActionButtons(document, editor);
const notesPanel = new NotesPanel(element('#notes', HTMLTextAreaElement), editor, showError);

const searchBox = new SearchBox(
  element('#search', HTMLInputElement),
  element('#search-result', HTMLElement),
  editor,
);

const unsavedDialog = new QuestionDialog(element('#unsaved', HTMLDialogElement), [
  'save',
  'discard',
]);
const commitText = () => editor.commitTitle() && notesPanel.commit();
const files = new DocumentFiles(editor, unsavedDialog, commitText, showMessage);
onClick('#new', () => void files.createNew());
onClick('#sample', () => void files.createSample());
onClick('#open', () => files.chooseAndOpen());
onClick('#save', () => save());
onExportClick('#export-markdown', () => files.exportMarkdown());
onExportClick('#export-svg', () => files.exportSvg({ includeCollapsed: false }));
onExportClick('#export-svg-all', () => files.exportSvg({ includeCollapsed: true }));

onClick('#dismiss', () => {
  showMessage('');
  editor.focus();
});

onClick('#zoom-in', () => editor.zoomBy(ZOOM_STEP));
onClick('#zoom-out', () => editor.zoomBy(1 / ZOOM_STEP));
onClick('#fit', () => editor.fitToView());

const SHORTCUTS: Readonly<Record<string, () => void>> = {
  s: save,
  o: () => files.chooseAndOpen(),
  f: () => searchBox.focus(),
};
document.addEventListener('keydown', (event) => {
  const isPlainMod = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
  const shortcut = isPlainMod ? SHORTCUTS[event.key.toLowerCase()] : undefined;
  if (!shortcut) return;
  // Otherwise the browser would save, open or search the web page.
  event.preventDefault();
  if (!event.repeat && !document.querySelector('dialog[open]')) shortcut();
});

window.addEventListener('beforeunload', (event) => {
  if (!commitText() || session.hasUnsavedChanges) event.preventDefault();
});

session.subscribe(showDocumentState);
showDocumentState();
element('#version', HTMLElement).textContent = `Version ${__APP_VERSION__}`;
editor.focus();

const recoveryStore = RecoveryStore.open();
const recovery =
  recoveryStore &&
  new Recovery(recoveryStore, session, () =>
    showMessage('The document is too large to be recovered after a crash. Save it regularly.'),
  );
const recoveryDialog = new QuestionDialog(element('#recovery', HTMLDialogElement), [
  'restore',
  'discard',
]);
void recovery?.offer((title, storedAt) => {
  const name = title.trim() || 'Untitled';
  element('#recovery-question', HTMLElement).textContent =
    `“${name}” has unsaved changes from ${storedAt.toLocaleString()}. Restore them?`;
  return recoveryDialog.ask();
});

function save(): void {
  files.save();
  // Saving is not a change of the document, so there is no event for it.
  showDocumentState();
  recovery?.update();
}

function showDocumentState(): void {
  const title = session.document.get(session.document.rootId)?.title.trim() || 'Untitled';
  const isUnsaved = session.hasUnsavedChanges;
  document.title = `${isUnsaved ? '• ' : ''}${title} – BrainTornado`;
  // Its place stays reserved: when the page moves during a click, the click misses.
  element('#document-state', HTMLElement).style.visibility = isUnsaved ? 'visible' : 'hidden';
}

function onExportClick(selector: string, action: () => void): void {
  onClick(selector, () => {
    element('#export-menu', HTMLElement).hidePopover();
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
