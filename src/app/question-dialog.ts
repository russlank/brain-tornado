/** Asks one question. Closing the dialog in any way but with one of the answers means to cancel. */
export class QuestionDialog<Answer extends string> {
  readonly #dialog: HTMLDialogElement;
  readonly #answers: readonly Answer[];

  /** The dialog has a form with `method="dialog"` and a button with the value of each answer. */
  constructor(dialog: HTMLDialogElement, answers: readonly Answer[]) {
    this.#dialog = dialog;
    this.#answers = answers;
  }

  /**
   * The dialog is modal, so the user cannot cause a second question while one is open. The device
   * can, by opening a file with the application. Then the answer counts for both.
   */
  ask(): Promise<Answer | 'cancel'> {
    const dialog = this.#dialog;
    // A browser may keep the previous answer when the dialog is closed with Escape.
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((resolve) => {
      const onClose = () => {
        // Only a clear answer may lead to a loss. After Escape, browsers report different values.
        resolve(this.#answers.find((answer) => answer === dialog.returnValue) ?? 'cancel');
      };
      dialog.addEventListener('close', onClose, { once: true });
    });
  }
}
