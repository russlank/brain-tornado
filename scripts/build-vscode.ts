// Builds the extension for VS Code in dist/vscode/ and packs it as
// dist/brain-tornado-vscode-<version>.vsix, with the server for AI assistants in it and beside it. Such a file is a ZIP archive with two descriptions in XML.
// The official tool would need some 200 more packages for that.
// Usage: node scripts/build-vscode.ts
import { appendFile, copyFile, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build, type InlineConfig } from 'vite';
import { withFullLinks } from './full-links.ts';
import { zip } from './zip.ts';

const OUT = 'dist/vscode';
const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
/** With the version of the application, so that there is only one. */
const manifest = { ...JSON.parse(await readFile('vscode/manifest.json', 'utf8')), version };

await rm(OUT, { recursive: true, force: true });
const shared: InlineConfig = { configFile: false, logLevel: 'warn', publicDir: false };
await build({
  ...shared,
  build: {
    outDir: OUT,
    target: 'node22',
    lib: { entry: 'vscode/host/extension.ts', formats: ['cjs'], fileName: () => 'extension.js' },
    rolldownOptions: { external: ['vscode'] },
  },
});
await build({
  ...shared,
  build: {
    outDir: `${OUT}/webview`,
    // Not newer than the engine of VS Code 1.101, the oldest version that the manifest allows.
    target: 'chrome132',
    cssTarget: 'chrome132',
    license: { fileName: 'licenses.md' },
    rolldownOptions: {
      input: 'vscode/webview/main.ts',
      output: { entryFileNames: 'main.js', assetFileNames: 'main[extname]' },
    },
  },
});
await build({
  ...shared,
  build: {
    outDir: OUT,
    emptyOutDir: false,
    target: 'node22',
    lib: { entry: 'mcp/main.ts', formats: ['es'], fileName: () => 'mcp.mjs' },
    license: { fileName: 'mcp-licenses.md' },
    rolldownOptions: { external: /^node:/ },
  },
});
// This file is also delivered alone, so it contains the licenses of what is bundled into it.
const licenses = await readFile(`${OUT}/mcp-licenses.md`, 'utf8');
await appendFile(`${OUT}/mcp.mjs`, `\n/*\n${licenses.replaceAll('*/', '* /')}*/\n`);
await rm(`${OUT}/mcp-licenses.md`);
await copyFile(`${OUT}/mcp.mjs`, `dist/brain-tornado-mcp-${version}.mjs`);
await writeFile(`${OUT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
// VS Code and the Marketplace show these pages, where links between files lead nowhere.
for (const [file, folder] of [
  ['README.md', 'vscode/'],
  ['CHANGELOG.md', ''],
] as const) {
  const text = withFullLinks(await readFile(folder + file, 'utf8'), { tag: `v${version}`, folder });
  await writeFile(`${OUT}/${file}`, text);
}
await copyFile('LICENSE', `${OUT}/LICENSE.txt`);
await copyFile('src/app/icons/icon-192.png', `${OUT}/icon.png`);

const content = new Map<string, Buffer>([
  ['[Content_Types].xml', Buffer.from(contentTypes())],
  ['extension.vsixmanifest', Buffer.from(packageManifest())],
]);
const entries = await readdir(OUT, { recursive: true, withFileTypes: true });
const paths = entries.filter((entry) => entry.isFile()).map((e) => join(e.parentPath, e.name));
for (const path of paths.sort()) {
  content.set(`extension${path.slice(OUT.length)}`, await readFile(path));
}
const file = `dist/brain-tornado-vscode-${version}.vsix`;
await writeFile(file, zip(content));
console.log(file);
console.log(`dist/brain-tornado-mcp-${version}.mjs`);

function contentTypes(): string {
  const types = {
    json: 'application/json',
    vsixmanifest: 'text/xml',
    js: 'application/javascript',
    mjs: 'application/javascript',
    css: 'text/css',
    md: 'text/markdown',
    txt: 'text/plain',
    png: 'image/png',
  };
  const lines = Object.entries(types).map(
    ([extension, type]) => `  <Default Extension=".${extension}" ContentType="${type}"/>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
${lines.join('\n')}
</Types>
`;
}

/** Repeats what the Marketplace and VS Code want to know before they open the package itself. */
function packageManifest(): string {
  const { name, publisher, displayName, description, categories, keywords, engines } = manifest;
  const { homepage, repository, bugs, contributes } = manifest;
  // With such a tag, VS Code suggests the extension to people who open a file with this ending.
  const endings = contributes.languages.flatMap(({ extensions }: { extensions: string[] }) =>
    extensions.map((ending) => `__ext_${ending.slice(1)}`),
  );
  const properties = {
    'Code.Engine': engines.vscode,
    'Code.ExtensionKind': 'workspace',
    'Code.ExecutesCode': 'true',
    'Services.Links.Source': repository.url,
    'Services.Links.Getstarted': repository.url,
    'Services.Links.GitHub': repository.url,
    'Services.Links.Support': bugs.url,
    'Services.Links.Learn': homepage,
    'Services.GitHubFlavoredMarkdown': 'true',
    'Services.Content.Pricing': 'Free',
  };
  const propertyLines = Object.entries(properties).map(
    ([id, value]) => `      <Property Id="Microsoft.VisualStudio.${id}" Value="${value}"/>`,
  );
  const assets = {
    'Microsoft.VisualStudio.Code.Manifest': 'package.json',
    'Microsoft.VisualStudio.Services.Content.Details': 'README.md',
    'Microsoft.VisualStudio.Services.Content.Changelog': 'CHANGELOG.md',
    'Microsoft.VisualStudio.Services.Content.License': 'LICENSE.txt',
    'Microsoft.VisualStudio.Services.Icons.Default': 'icon.png',
  };
  const lines = Object.entries(assets).map(
    ([type, path]) => `    <Asset Type="${type}" Path="extension/${path}" Addressable="true"/>`,
  );
  return `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${name}" Version="${version}" Publisher="${publisher}"/>
    <DisplayName>${displayName}</DisplayName>
    <Description xml:space="preserve">${description}</Description>
    <Tags>${[...keywords, ...endings].join(',')}</Tags>
    <Categories>${categories.join(',')}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
${propertyLines.join('\n')}
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
${lines.join('\n')}
  </Assets>
</PackageManifest>
`;
}
