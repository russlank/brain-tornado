import { createSession } from '../core/index.ts';
import { Editor } from '../editor/index.ts';
import './app.css';
import { createSampleDocument } from './sample-document.ts';

const ZOOM_STEP = 1.25;

const opened = createSession(createSampleDocument());
if (!opened.ok) throw new Error(opened.error.message);

const editor = new Editor(element('#workspace'), opened.session);
element('#zoom-in').addEventListener('click', () => editor.zoomBy(ZOOM_STEP));
element('#zoom-out').addEventListener('click', () => editor.zoomBy(1 / ZOOM_STEP));
element('#fit').addEventListener('click', () => editor.fitToView());
element('#version').textContent = `Version ${__APP_VERSION__}`;

function element(selector: string): Element {
  const found = document.querySelector(selector);
  if (!found) throw new Error(`Missing element: ${selector}`);
  return found;
}
