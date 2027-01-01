/** Less is not a keyboard, but for example the bar with the address, which comes and goes. */
const MIN_HEIGHT = 120;

/**
 * Keeps the page above a keyboard on the screen. Browsers lay it over the page and tell only how
 * much is left. The style sheet gets the height of the keyboard as `--keyboard`, and the root
 * element has `data-keyboard` while it is there.
 */
export function followScreenKeyboard(): void {
  const view = window.visualViewport;
  if (!view) return;
  const root = document.documentElement;
  const update = () => {
    // When the user has enlarged the page, less of it is visible without any keyboard.
    const covered = view.scale > 1.05 ? 0 : window.innerHeight - view.height;
    const isShown = covered >= MIN_HEIGHT;
    root.style.setProperty('--keyboard', isShown ? `${Math.round(covered)}px` : '0px');
    root.toggleAttribute('data-keyboard', isShown);
    // Safari moves the page to show the field, which is visible anyway now.
    if (isShown) window.scrollTo(0, 0);
  };
  view.addEventListener('resize', update);
  update();
}
