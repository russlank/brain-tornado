// An editor whose document is on the server of this folder. `?document=<name>` chooses another one.
import { createDocument, createSession, Editor } from 'brain-tornado';
import { Connection, type ConnectionState } from './connection.ts';

const name = new URLSearchParams(location.search).get('document') ?? 'demo';

// Something to show until the document arrives.
const opened = createSession(createDocument('…'));
if (!opened.ok) throw new Error(opened.error.message);
const { session } = opened;
const showMessage = (message: string) => (find('#message').textContent = message);
const editor = new Editor(find('#diagram'), session, {
  label: name,
  onRejected: (error) => showMessage(error.message),
});

let waiting = 0;
new Connection(session, `/api/documents/${encodeURIComponent(name)}`, {
  onState: (state) => {
    ({ waiting } = state);
    find('#state').textContent = describe(state);
  },
  onLostEdits: (count) =>
    showMessage(
      `Someone else has changed the same ideas. Look at your last changes: ${count} could not be repeated.`,
    ),
});
find('#second').setAttribute('href', location.href);
window.addEventListener('beforeunload', (event) => {
  if (!editor.commitText() || waiting > 0) event.preventDefault();
});
editor.focus();

function describe({ isConnected, waiting }: ConnectionState): string {
  if (!isConnected) return `No connection. Edits that wait here: ${waiting}`;
  return waiting > 0 ? 'Saving …' : `“${name}” is saved on the server`;
}

function find(selector: string): Element {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}
