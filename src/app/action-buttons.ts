import type { ActionName, Editor } from '../editor/index.ts';

/**
 * Connects every button with a `data-action` attribute to that action of the editor, and shows
 * whether it is available. An unavailable button keeps its place in the tab order, so that the
 * keyboard focus is not lost when an action makes itself unavailable.
 */
export function connectActionButtons(root: ParentNode, editor: Editor): void {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-action]')];
  const update = () => {
    for (const button of buttons) {
      button.setAttribute('aria-disabled', String(!editor.canRun(actionOf(button))));
    }
  };
  for (const button of buttons) {
    const name = actionOf(button);
    button.title = editor.describe(name);
    button.addEventListener('click', (event) => {
      // After a click with a pointer, typing goes on in the diagram. The keyboard stays here, except
      // that an action may open a text field.
      if (event.detail > 0) editor.focus();
      editor.run(name);
    });
  }
  editor.session.subscribe(update);
  editor.view.subscribe(update);
  update();
}

function actionOf(button: HTMLButtonElement): ActionName {
  return button.dataset['action'] as ActionName;
}
