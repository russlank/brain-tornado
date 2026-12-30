import type { KeyBinding } from '../interaction/index.ts';
import type { ActionName } from './actions.ts';

/**
 * Tab adds a child only while something is selected. After Escape it moves the focus out of the
 * diagram as usual, and Shift+Tab always does.
 */
export const DEFAULT_KEYS: readonly KeyBinding<ActionName>[] = [
  { key: 'Tab', action: 'add-child' },
  { key: 'Enter', action: 'add-sibling' },
  { key: 'F2', action: 'rename' },
  { key: 'Delete', action: 'delete' },
  { key: 'Backspace', action: 'delete' },
  { key: 'd', mod: true, action: 'duplicate' },
  { key: 'ArrowUp', alt: true, repeat: true, action: 'move-up' },
  { key: 'ArrowDown', alt: true, repeat: true, action: 'move-down' },
  { key: 'z', mod: true, repeat: true, action: 'undo' },
  { key: 'z', mod: true, shift: true, repeat: true, action: 'redo' },
  { key: 'y', mod: true, repeat: true, action: 'redo' },
  { key: ' ', action: 'toggle-collapsed' },
  { key: 'Escape', action: 'clear-selection' },
  { key: 'Home', action: 'go-to-root' },
  { key: 'ArrowLeft', repeat: true, action: 'go-left' },
  { key: 'ArrowRight', repeat: true, action: 'go-right' },
  { key: 'ArrowUp', repeat: true, action: 'go-up' },
  { key: 'ArrowDown', repeat: true, action: 'go-down' },
  { key: 'ArrowLeft', shift: true, repeat: true, action: 'extend-left' },
  { key: 'ArrowRight', shift: true, repeat: true, action: 'extend-right' },
  { key: 'ArrowUp', shift: true, repeat: true, action: 'extend-up' },
  { key: 'ArrowDown', shift: true, repeat: true, action: 'extend-down' },
];
