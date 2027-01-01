/** Also a phone on its side, which is wide but low. */
const SMALL_SCREEN = '(max-width: 45rem), (max-height: 30rem)';

export interface SmallScreenElements {
  readonly toolbar: HTMLElement;
  readonly viewBar: HTMLElement;
  readonly statusBar: HTMLElement;
}

/**
 * On a small screen, the toolbar becomes a menu with the names of its buttons, and takes the
 * buttons for the view in. Two short bars have what is needed most. `data-layout` tells the style
 * sheet which layout it is.
 */
export class SmallScreen {
  readonly #elements: SmallScreenElements;
  readonly #query = matchMedia(SMALL_SCREEN);

  constructor(elements: SmallScreenElements) {
    this.#elements = elements;
    this.#query.addEventListener('change', () => this.#arrange());
    this.#arrange();
    const { toolbar } = elements;
    // After the button itself has done its work.
    toolbar.addEventListener('click', ({ target }) => {
      const button = target instanceof Element ? target.closest('button') : null;
      // Some open a menu of their own, and others are often used several times.
      if (button && !button.hasAttribute('popovertarget') && !button.closest('[data-stays-open]')) {
        this.closeMenu();
      }
    });
  }

  /** Also closes what was opened from the menu. */
  closeMenu(): void {
    const { toolbar } = this.#elements;
    if (toolbar.popover !== null && toolbar.matches(':popover-open')) toolbar.hidePopover();
  }

  #arrange(): void {
    const { toolbar, viewBar, statusBar } = this.#elements;
    const isSmall = this.#query.matches;
    document.documentElement.dataset['layout'] = isSmall ? 'small' : 'large';
    toolbar.popover = isSmall ? 'auto' : null;
    (isSmall ? toolbar : statusBar).append(viewBar);
  }
}
