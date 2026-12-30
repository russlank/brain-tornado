import { expect, test } from 'vitest';
import { SCHEMA_VERSION } from '../../src/core/index.ts';

test('the core loads without a DOM', () => {
  expect(globalThis).not.toHaveProperty('document');
  expect(SCHEMA_VERSION).toBe(1);
});
