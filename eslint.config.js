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

/** A folder of `src` may import only its own files and the index of the parts listed here. */
function part(name, allowed, packages = []) {
  const own =
    '\\./|\\.\\./(?!\\.\\./)(?!(?:core|formats|geometry|layout|view|renderer-svg|interaction|editor|ui|app)/)';
  const others = allowed.length > 0 ? `|(?:\\.\\./)+(?:${allowed.join('|')})/index\\.ts$` : '';
  const external = packages.length > 0 ? `|(?:${packages.join('|')})$` : '';
  const message = `src/${name} may import only its own files and the index of: ${allowed.join(', ') || 'nothing'}.`;
  const patterns = [{ regex: `^(?!${own}${others}${external})`, message }];
  return {
    files: [`src/${name}/**/*.ts`],
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  };
}

/** A program outside of `src` may import only these files of it. */
function host(name, allowed) {
  const message = `${name} may import from src only: ${allowed.join(', ')}.`;
  const patterns = [{ regex: `/src/(?!(?:${allowed.join('|')})\\.ts$)`, message }];
  return {
    files: [`${name}/**/*.ts`],
    rules: { 'no-restricted-imports': ['error', { patterns }] },
  };
}

export default tseslint.config(
  { ignores: ['dist', 'node_modules'] },
  {
    files: ['**/*.{ts,js}'],
    extends: [js.configs.recommended, ...tseslint.configs.strict],
  },
  // tsconfig/core.json keeps the DOM and other source folders out of the core. These rules keep
  // packages out and the layers in order: session -> commands -> model.
  coreLayer('src/core/**/*.ts', []),
  coreLayer('src/core/commands/**/*.ts', ['session']),
  coreLayer('src/core/model/**/*.ts', ['commands', 'session']),
  part('formats', ['core'], ['markdown-it']),
  part('geometry', []),
  part('layout', ['core', 'geometry']),
  part('view', ['core', 'geometry']),
  part('renderer-svg', ['core', 'geometry', 'layout', 'view']),
  part('interaction', ['core', 'geometry']),
  part('editor', ['core', 'geometry', 'interaction', 'layout', 'renderer-svg', 'view']),
  part('ui', ['core', 'editor', 'formats']),
  part('app', ['core', 'editor', 'formats', 'ui']),
  part('service-worker', []),
  host('vscode', ['core/index', 'editor/index', 'formats/index', 'ui/index']),
  host('mcp', ['headless']),
);
