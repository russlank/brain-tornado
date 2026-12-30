import { expect, test } from 'vitest';
import '../../src/core/index.ts';

test('the core tests run without a DOM', () => {
  expect(globalThis).not.toHaveProperty('document');
  expect(globalThis).not.toHaveProperty('window');
});
