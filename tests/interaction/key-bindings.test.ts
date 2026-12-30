import { afterEach, expect, test, vi } from 'vitest';
import {
  describeBinding,
  findBinding,
  type KeyBinding,
} from '../../src/interaction/key-bindings.ts';

const bindings: readonly KeyBinding<string>[] = [
  { key: 'n', alt: true, action: 'new' },
  { key: 'z', mod: true, shift: true, action: 'redo' },
  { key: '+', shift: true, action: 'zoom-in' },
];

const press = (key: string, code: string, modifiers = {}) => ({
  key,
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  repeat: false,
  isComposing: false,
  ...modifiers,
});

afterEach(() => vi.unstubAllGlobals());

test('finds the action by key and modifiers', () => {
  const find = (key: string, code: string, modifiers = {}) =>
    findBinding(bindings, press(key, code, modifiers))?.action;
  expect(find('n', 'KeyN', { altKey: true })).toBe('new');
  expect(find('n', 'KeyN')).toBeUndefined();
  expect(find('Z', 'KeyZ', { ctrlKey: true, shiftKey: true })).toBe('redo');
  expect(find('Z', 'KeyZ', { metaKey: true, shiftKey: true })).toBe('redo');
  expect(find('n', 'KeyN', { altKey: true, isComposing: true })).toBeUndefined();
});

test('finds letters that Option turns into other characters on a Mac', () => {
  expect(findBinding(bindings, press('˜', 'KeyN', { altKey: true }))?.action).toBe('new');
  expect(findBinding(bindings, press('Dead', 'KeyN', { altKey: true }))?.action).toBe('new');
});

test.each([
  ['X11; Linux x86_64', ['Alt+N', 'Ctrl+Shift+Z', '+']],
  ['Macintosh; Intel Mac OS X', ['Option+N', 'Cmd+Shift+Z', '+']],
])('describes keys for %s', (userAgent, expected) => {
  vi.stubGlobal('navigator', { userAgent });
  expect(bindings.map(describeBinding)).toEqual(expected);
});
