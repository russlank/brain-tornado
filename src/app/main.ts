import { createDocument, createSession, type DocumentData } from '../core/index.ts';
import { Editor } from '../editor/index.ts';
import './app.css';
import { connectActionButtons } from './action-buttons.ts';
import { NotesPanel } from './notes-panel.ts';
import { createSampleDocument } from './sample-document.ts';

const ZOOM_STEP = 1.25;

const opened = createSession(createSampleDocument());
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;

const status = element('#status', HTMLElement);
const showError = (error: { readonly message: string }) => (status.textContent = error.message);
session.subscribe(() => (status.textContent = ''));

const editor = new Editor(element('#workspace', HTMLElement), session, { onRejected: showError });
connectActionButtons(document, editor);
new NotesPanel(element('#notes', HTMLTextAreaElement), editor, showError);

onClick('#new', () => replaceDocument(createDocument('New idea')));
onClick('#sample', () => replaceDocument(createSampleDocument()));
onClick('#zoom-in', () => editor.zoomBy(ZOOM_STEP));
onClick('#zoom-out', () => editor.zoomBy(1 / ZOOM_STEP));
onClick('#fit', () => editor.fitToView());
element('#version', HTMLElement).textContent = `Version ${__APP_VERSION__}`;
editor.focus();

function replaceDocument(data: DocumentData): void {
  if (session.hasUnsavedChanges && !confirm('Discard the changes to the current document?')) return;
  session.load(data);
  editor.focus();
}

function onClick(selector: string, action: () => void): void {
  element(selector, HTMLButtonElement).addEventListener('click', action);
}

function element<T extends Element>(selector: string, type: new () => T): T {
  const found = document.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`Missing element: ${selector}`);
  return found;
}
