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
  { key: 'F2', shift: true, action: 'show-notes' },
  { key: 'Delete', action: 'delete' },
  { key: 'Backspace', action: 'delete' },
  { key: 'd', mod: true, action: 'duplicate' },
  { key: 'r', action: 'refer' },
  { key: 'r', shift: true, action: 'next-reference' },
  { key: 'a', action: 'change-arrows' },
  { key: 'ArrowUp', alt: true, repeat: true, action: 'move-up' },
  { key: 'ArrowDown', alt: true, repeat: true, action: 'move-down' },
  // Otherwise the browser would go to another page when a branch cannot move any further.
  { key: 'ArrowLeft', alt: true, repeat: true, reserved: true, action: 'move-out' },
  { key: 'ArrowRight', alt: true, repeat: true, reserved: true, action: 'move-in' },
  { key: 'z', mod: true, repeat: true, action: 'undo' },
  { key: 'z', mod: true, shift: true, repeat: true, action: 'redo' },
  { key: 'y', mod: true, repeat: true, action: 'redo' },
  { key: ' ', action: 'toggle-collapsed' },
  { key: ' ', shift: true, action: 'toggle-all-levels' },
  { key: 'e', repeat: true, action: 'expand-level' },
  { key: 'e', shift: true, action: 'expand-all' },
  { key: 'c', repeat: true, action: 'collapse-level' },
  { key: 'c', shift: true, action: 'collapse-all' },
  // Plus is typed with Shift on some keyboards and without it on others.
  { key: '+', repeat: true, action: 'zoom-in' },
  { key: '+', shift: true, repeat: true, action: 'zoom-in' },
  { key: '-', repeat: true, action: 'zoom-out' },
  { key: '0', action: 'fit-to-view' },
  { key: 'ArrowLeft', mod: true, repeat: true, action: 'pan-left' },
  { key: 'ArrowRight', mod: true, repeat: true, action: 'pan-right' },
  { key: 'ArrowUp', mod: true, repeat: true, action: 'pan-up' },
  { key: 'ArrowDown', mod: true, repeat: true, action: 'pan-down' },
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
