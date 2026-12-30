/** A key that starts an action. Modifiers that are left out must not be pressed. */
export interface KeyBinding<Action extends string> {
  /** As in `KeyboardEvent.key`; letters in lower case. */
  readonly key: string;
  /** Ctrl, or Cmd on a Mac. */
  readonly mod?: boolean;
  readonly alt?: boolean;
  readonly shift?: boolean;
  /** Whether holding the key down repeats the action. */
  readonly repeat?: boolean;
  /** Keeps the key from the browser even when the action is not available now. */
  readonly reserved?: boolean;
  readonly action: Action;
}

type KeyPress = Pick<
  KeyboardEvent,
  'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'isComposing'
>;

export function findBinding<Action extends string>(
  bindings: readonly KeyBinding<Action>[],
  press: KeyPress,
): KeyBinding<Action> | undefined {
  if (press.isComposing) return undefined;
  const key = keyOf(press);
  return bindings.find(
    (binding) =>
      binding.key === key &&
      (binding.mod ?? false) === (press.ctrlKey || press.metaKey) &&
      (binding.alt ?? false) === press.altKey &&
      (binding.shift ?? false) === press.shiftKey,
  );
}

function keyOf({ key, code, altKey }: KeyPress): string {
  // With Option, a Mac types other characters, such as "˜" for N.
  const letter = altKey && !/^[a-z]$/i.test(key) ? /^Key([A-Z])$/.exec(code)?.[1] : undefined;
  if (letter) return letter.toLowerCase();
  return key.length === 1 ? key.toLowerCase() : key;
}

const KEY_NAMES: Readonly<Record<string, string>> = {
  ' ': 'Space',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
};

/** The keys as shown to the user, for example `Ctrl+Shift+Z`. */
export function describeBinding(binding: KeyBinding<string>): string {
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);
  const { key } = binding;
  // The sign itself tells how to type it.
  const shift = binding.shift && !/^[^a-z\s]$/.test(key);
  const name = KEY_NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key);
  return [
    binding.mod && (isMac ? 'Cmd' : 'Ctrl'),
    binding.alt && (isMac ? 'Option' : 'Alt'),
    shift && 'Shift',
    name,
  ]
    .filter(Boolean)
    .join('+');
}

/**
 * Runs actions for keys pressed while the element itself has the focus. A key keeps its normal
 * effect when it has no binding or when `run` reports that the action is not available.
 */
export function attachKeyboard<Action extends string>(
  element: SVGSVGElement,
  bindings: readonly KeyBinding<Action>[],
  run: (action: Action) => boolean,
  signal: AbortSignal,
): void {
  const onKeyDown = (event: KeyboardEvent) => {
    const binding = findBinding(bindings, event);
    if (!binding) return;
    if (event.repeat && !binding.repeat) event.preventDefault();
    else if (run(binding.action) || binding.reserved) event.preventDefault();
  };
  element.addEventListener('keydown', onKeyDown, { signal });
}
