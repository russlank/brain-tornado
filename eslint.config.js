import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/** A later, more specific entry replaces the rule, so each one repeats the package ban. */
function coreLayer(files, forbiddenLayers) {
  const patterns = [{ regex: '^[^.]', message: 'The core has no package dependencies.' }];
  if (forbiddenLayers.length > 0) {
    patterns.push({
      regex: `^\\.\\./(${forbiddenLayers.join('|')})/`,
      message: 'A lower layer must not import from a higher one.',
    });
  }
  return { files: [files], rules: { 'no-restricted-imports': ['error', { patterns }] } };
}

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'test-results', 'playwright-report'] },
  {
    files: ['**/*.{ts,js}'],
    extends: [js.configs.recommended, ...tseslint.configs.strict],
  },
  // tsconfig.core.json keeps the DOM and other source folders out of the core. These rules keep
  // packages out and the layers in order: session -> commands -> model.
  coreLayer('src/core/**/*.ts', []),
  coreLayer('src/core/commands/**/*.ts', ['session']),
  coreLayer('src/core/model/**/*.ts', ['commands', 'session']),
  {
    files: ['src/!(core)/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '/core/(?!index\\.ts$)', message: 'Import from core/index.ts.' }] },
      ],
    },
  },
);
