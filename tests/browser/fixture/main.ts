import { createSession, type DocumentData, type DocumentSession } from '../../../src/core/index.ts';
import { Editor, type EditorOptions } from '../../../src/editor/index.ts';

/** Lets tests create editors without the application around them. */
const fixture = {
  open(data: DocumentData): DocumentSession {
    const opened = createSession(data);
    if (!opened.ok) throw new Error(opened.error.message);
    return opened.session;
  },
  edit(selector: string, session: DocumentSession, options?: EditorOptions): Editor {
    const container = document.querySelector(selector);
    if (!container) throw new Error(`Missing element: ${selector}`);
    return new Editor(container, session, options);
  },
  /** Resolves when everything requested so far has been drawn. */
  drawn: () =>
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
};

export type Fixture = typeof fixture;

declare global {
  interface Window {
    fixture: Fixture;
  }
}

window.fixture = fixture;
