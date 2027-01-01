const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

/**
 * Makes a toolbar or menu a single stop for the Tab key. Arrow keys, Home and End go from button to
 * button, and the bar remembers where the user was.
 */
export function attachArrowKeys(bar: HTMLElement): void {
  const buttons = [...bar.querySelectorAll('button')];
  const makeStop = (stop: Element | undefined) => {
    for (const button of buttons) button.tabIndex = button === stop ? 0 : -1;
  };
  makeStop(buttons[0]);
  bar.addEventListener('focusin', ({ target }) => makeStop(target as Element));
  bar.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    const step = STEPS[event.key];
    let next: HTMLButtonElement | undefined;
    if (event.key === 'Home') next = buttons[0];
    else if (event.key === 'End') next = buttons.at(-1);
    else if (step !== undefined) next = buttons.at((current + step) % buttons.length);
    if (!next) return;
    event.preventDefault();
    next.focus();
  });
}

/** Moves the focus to the next or previous visible area. Each one says how it takes the focus. */
export function goToArea(areas: readonly Area[], step: 1 | -1): void {
  const visible = areas.filter(({ element }) => element.checkVisibility());
  const current = visible.findIndex(({ element }) => element.contains(document.activeElement));
  const start = current < 0 && step < 0 ? 0 : current;
  visible.at((start + step) % visible.length)?.focus();
}

export interface Area {
  readonly element: Element;
  focus(): void;
}
