import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';

const PAGES = [
  'README.md',
  'examples/README.md',
  'examples/server/README.md',
  'vscode/README.md',
  ...readdirSync('docs').filter(isPage).map(inDocs),
];

/** Files that the recipes of the developer guide let the reader create. */
const RECIPE_FILES = ['src/formats/outline.ts', 'tests/formats/outline.test.ts'];

function isPage(file: string): boolean {
  return file.endsWith('.md');
}

function inDocs(file: string): string {
  return join('docs', file);
}

const read = (file: string) => readFileSync(file, 'utf8');
const withoutCode = (text: string) => text.replace(/^```[^]*?^```$/gm, '');
const withoutSpace = (text: string) => text.replace(/\s+/g, '');

/** The anchors that the headings of a page get on GitHub and Forgejo. */
function anchorsOf(page: string): string[] {
  const headings = withoutCode(read(page)).matchAll(/^#+ (.+)$/gm);
  return [...headings].map(([, heading = '']) =>
    heading
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\- ]/gu, '')
      .replaceAll(' ', '-'),
  );
}

/** Docker Hub shows this page, so its links lead to the files of the release on GitHub. */
test('the page for Docker Hub links to existing files', () => {
  const links = read('deploy/dockerhub/README.md').matchAll(
    /russlank\/brain-tornado\/(?:blob\/)?v[\d.]+\/([\w./-]+)/g,
  );
  const files = [...links].map(([, file = '']) => file);
  expect(files).toContain('docs/deployment.md');
  expect(files.filter((file) => !existsSync(file))).toEqual([]);
});

describe.each(PAGES)('%s', (page) => {
  const text = read(page);

  test('quotes code as it is in its source', () => {
    const quotes = [
      ...text.matchAll(/^<!-- source: (\S+) -->\n\n```\w+\n([^]*?)^```$/gm),
    ] as unknown as [string, string, string][];
    // A marker without a code block behind it would check nothing.
    expect(quotes).toHaveLength(withoutCode(text).split('<!-- source:').length - 1);
    const outdated = quotes.filter(
      ([, file, code]) => !withoutSpace(read(file)).includes(withoutSpace(code)),
    );
    expect(outdated.map(([, file, code]) => `${file}: ${code}`)).toEqual([]);
  });

  test('links to existing files and headings', () => {
    const links = [...withoutCode(text).matchAll(/\]\(([^)\s]+)\)|(?:src|srcset)="([^"]+)"/g)].map(
      ([, link, source]) => link ?? source ?? '',
    );
    const broken = links.filter((link) => {
      if (/^https?:/.test(link)) return false;
      const [path, anchor] = link.split('#') as [string, string | undefined];
      const target = path === '' ? page : join(dirname(page), path);
      if (!existsSync(target)) return true;
      return anchor !== undefined && !anchorsOf(target).includes(anchor);
    });
    expect(broken).toEqual([]);
  });

  test('has all sections in its list of contents, if there is one', () => {
    const plain = withoutCode(text);
    const isListed = (heading: string) => plain.includes(`\n- [${heading}](#`);
    const [, ...sections] = plain.split(/^## /m);
    const missing = sections.flatMap((section) => {
      const title = section.slice(0, section.indexOf('\n'));
      const parts = [...section.matchAll(/^### (.+)$/gm)].map(([, part = '']) => part);
      // A list can name the parts of a section instead of the section.
      if (parts.some(isListed)) return parts.filter((part) => !isListed(part));
      return isListed(title) ? [] : [title];
    });
    // Short pages have no list.
    expect(missing).toEqual(/^- \[.+\]\(#/m.test(plain) ? [] : missing);
  });

  test('names existing files', () => {
    const names = [
      ...text.matchAll(/`((?:src|tests|scripts|examples|deploy|tsconfig)\/[\w./-]+)`/g),
    ];
    const missing = names
      .map(([, name = '']) => name)
      .filter((name) => !existsSync(name) && !RECIPE_FILES.includes(name));
    expect(missing).toEqual([]);
  });
});
