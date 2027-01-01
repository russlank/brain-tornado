import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { test } from './vscode.ts';

/** The picture of the extension. Taken with DOCS_IMAGES=1, because VS Code itself changes often. */
test.skip(!process.env['DOCS_IMAGES'], 'Pictures are only taken on request.');
test.use({
  files: {
    'launch.braintornado': readFileSync('examples/documents/product-launch.braintornado', 'utf8'),
  },
});

for (const [name, theme] of [
  ['light', 'Light Modern'],
  ['dark', 'Dark Modern'],
] as const) {
  test(`picture in ${name} colors`, async ({ vscode }) => {
    await vscode.write(
      '../user/User/settings.json',
      JSON.stringify({
        'workbench.colorTheme': `Default ${theme}`,
        'workbench.startupEditor': 'none',
        'window.commandCenter': false,
        'chat.commandCenter.enabled': false,
      }),
    );
    await vscode.open('launch.braintornado');
    const diagram = vscode.diagram();
    await diagram.getByRole('treeitem', { name: 'Goals', exact: true }).click();
    await diagram.getByRole('button', { name: 'Fit' }).click();
    await diagram.getByRole('button', { name: 'Notes', exact: true }).click();
    await expect(diagram.getByRole('textbox', { name: 'Notes' })).toBeFocused();
    await vscode.page.screenshot({ path: `docs/images/vscode-${name}.png` });
  });
}
