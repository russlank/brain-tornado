import { describeBinding, findBinding, type KeyBinding } from '../editor/index.ts';

/** Something that the host can do, such as the application. The actions of the editor are not among them. */
export interface Command {
  readonly label: string;
  /** The first one is shown on the button. */
  readonly keys: readonly Omit<KeyBinding<string>, 'action'>[];
  run(): void;
}

/**
 * Connects commands with their keys everywhere on the page, and with every button that names one in
 * `data-command`. The diagram handles its own keys first. Keys do nothing while it is not active.
 */
export function connectCommands(
  commands: Readonly<Record<string, Command>>,
  isActive: () => boolean = () => true,
): void {
  for (const button of document.querySelectorAll<HTMLElement>('button[data-command]')) {
    const command = commands[button.dataset['command'] ?? ''];
    if (!command) throw new Error(`Unknown command: ${button.dataset['command']}`);
    button.title = describeCommand(command);
    button.addEventListener('click', () => command.run());
  }

  const bindings = Object.entries(commands).flatMap(([action, { keys }]) =>
    keys.map((key) => ({ ...key, action })),
  );
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !isActive()) return;
    const binding = findBinding(bindings, event);
    if (!binding || (isTextField(event.target) && isTyped(binding))) return;
    // Otherwise the browser would save, open or search the web page.
    event.preventDefault();
    if (event.repeat && !binding.repeat) return;
    if (!document.querySelector('dialog[open]')) commands[binding.action]?.run();
  });
}

export function keysOf({ keys }: Command): string[] {
  return [...new Set(keys.map((key) => describeBinding({ ...key, action: '' })))];
}

/** For a tooltip, for example `Find (Ctrl+F)`. */
export function describeCommand(command: Command): string {
  const [key] = keysOf(command);
  return key === undefined ? command.label : `${command.label} (${key})`;
}

function isTyped({ key, mod, alt }: KeyBinding<string>): boolean {
  return key.length === 1 && !mod && !alt;
}

function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
}
