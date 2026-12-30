// Shows how another application embeds editors. It uses nothing but the public API.
import { createDocument, createSession, Editor, markdownCodec } from 'brain-tornado';

embed('#goals', 'Goals of the project');
embed('#risks', 'Risks of the project');

/** Each call makes an independent document with its own editor and undo history. */
function embed(selector: string, title: string): void {
  const opened = createSession(createDocument(title));
  if (!opened.ok) throw new Error(opened.error.message);
  const { session } = opened;

  const editor = new Editor(find(`${selector} .diagram`), session, {
    label: title,
    onRejected: (error) => alert(error.message),
  });

  // The application can edit the document too. The editor follows every change.
  for (const idea of ['First idea', 'Second idea']) {
    const { rootId } = session.document;
    session.execute({ type: 'add-child', parentId: rootId, node: { title: idea } });
  }

  // The application follows the document as well, here to show it as Markdown.
  const output = find(`${selector} pre`);
  const undo = find(`${selector} .undo`);
  const update = () => {
    const result = markdownCodec.encode(session.document);
    output.textContent = result.ok ? result.text : '';
    undo.toggleAttribute('disabled', !editor.canRun('undo'));
  };
  const unsubscribe = session.subscribe(update);
  update();

  undo.addEventListener('click', () => editor.run('undo'));
  find(`${selector} .remove`).addEventListener('click', () => {
    editor.dispose(); // keeps a title that is being typed
    unsubscribe();
    find(selector).remove();
  });
}

function find(selector: string): Element {
  const element = document.querySelector(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
}
