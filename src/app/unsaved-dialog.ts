export type UnsavedAnswer = 'save' | 'discard' | 'cancel';

/** Asks what to do with unsaved changes. Closing the dialog in any other way means to cancel. */
export class UnsavedDialog {
  readonly #dialog: HTMLDialogElement;

  /** The dialog has a form with `method="dialog"` and a button for each answer. */
  constructor(dialog: HTMLDialogElement) {
    this.#dialog = dialog;
  }

  /** The dialog is modal, so the user cannot cause a second question while one is open. */
  ask(): Promise<UnsavedAnswer> {
    const dialog = this.#dialog;
    // A browser may keep the previous answer when the dialog is closed with Escape.
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      const onClose = () => {
        const { returnValue } = dialog;
        // Only a clear answer may lead to a loss. After Escape, browsers report different values.
        resolve(returnValue === 'save' || returnValue === 'discard' ? returnValue : 'cancel');
      };
      dialog.addEventListener('close', onClose, { once: true });
    });
  }
}
