import { expect, test } from 'vitest';
import { withFullLinks } from '../../scripts/full-links.ts';

const options = { tag: 'v1.2.3', repository: 'a/b' };

test('links to the files of the version', () => {
  expect(withFullLinks('[A](docs/a.md#part), [web](https://c.d), [here](#x)', options)).toBe(
    '[A](https://github.com/a/b/blob/v1.2.3/docs/a.md#part), [web](https://c.d), [here](#x)',
  );
});

test('starts at the folder of the text, and takes pictures as files', () => {
  const text = '![View](../docs/v.png) [A](../docs/a.md) ![Web](https://c.d/e.png)';
  expect(withFullLinks(text, { ...options, folder: 'vscode/' })).toBe(
    '![View](https://raw.githubusercontent.com/a/b/v1.2.3/docs/v.png) ' +
      '[A](https://github.com/a/b/blob/v1.2.3/docs/a.md) ![Web](https://c.d/e.png)',
  );
});
