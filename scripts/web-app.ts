// A plugin for Vite that makes the application installable. It adds the description that browsers need
// for that (the manifest), the service worker with the list of files to keep, and the version file that
// a running application compares itself with.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const WORKER = 'service-worker.js';
const ICONS = [
  { file: 'icon-192.png', sizes: '192x192', purpose: 'any' },
  { file: 'icon-512.png', sizes: '512x512', purpose: 'any' },
  // With space around it, because some systems cut icons to a circle.
  { file: 'icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' },
];

export interface Release {
  readonly version: string;
  /** Empty when it is unknown. */
  readonly commit: string;
}

export function webApp(release: Release): Plugin {
  return {
    name: 'web-app',
    apply: 'build',
    enforce: 'post',
    buildStart() {
      this.emitFile({
        type: 'chunk',
        id: 'src/service-worker/service-worker.ts',
        fileName: WORKER,
      });
    },
    transformIndexHtml: () => [
      {
        tag: 'link',
        // With cookies, for servers that ask for a login.
        attrs: {
          rel: 'manifest',
          href: './manifest.webmanifest',
          crossorigin: 'use-credentials',
        },
        injectTo: 'head',
      },
    ],
    generateBundle(_options, bundle) {
      const icons = ICONS.map(({ file, sizes, purpose }) => {
        const source = readFileSync(`src/app/icons/${file}`);
        const reference = this.emitFile({ type: 'asset', name: file, source });
        return { src: `./${this.getFileName(reference)}`, sizes, purpose, type: 'image/png' };
      });
      const added = {
        'manifest.webmanifest': JSON.stringify(manifestWith(icons), null, 2),
        'version.json': JSON.stringify(release),
      };
      for (const [fileName, source] of Object.entries(added)) {
        this.emitFile({ type: 'asset', fileName, source });
      }

      const worker = bundle[WORKER];
      if (worker?.type !== 'chunk') throw new Error('The service worker was not built.');
      const page = bundle['index.html'];
      if (page?.type !== 'asset') throw new Error('The page was not built.');
      const files = [
        './',
        ...Object.keys(added),
        ...icons.map(({ src }) => src.slice(2)),
        ...Object.keys(bundle).filter(isNeededOffline),
      ];
      // The other names contain a hash of the content.
      const content = [...files, page.source, ...Object.values(added), worker.code].join('\n');
      const id = createHash('sha256').update(content).digest('hex').slice(0, 16);
      worker.code = worker.code
        .replace('__BUILD_ID__', id)
        .replace('__FILES__', [...new Set(files)].sort().join(' '));
    },
  };
}

/** Pictures for previews of links are for other programs. */
function isNeededOffline(file: string): boolean {
  return file.startsWith('assets/') && !/link-preview|\.map$/.test(file);
}

function manifestWith(icons: readonly object[]) {
  return {
    name: 'BrainTornado',
    short_name: 'BrainTornado',
    description: 'A lightweight tool to brainstorm, organize ideas, take notes and make plans.',
    lang: 'en',
    // Relative to the manifest, so that the application works in any folder.
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#f4f6f9',
    theme_color: '#ffffff',
    categories: ['productivity'],
    icons,
    file_handlers: [
      {
        action: './',
        accept: { 'application/vnd.braintornado+json': ['.braintornado'] },
      },
    ],
    // Each file opens in a window of its own, so that it never replaces another document.
    launch_handler: { client_mode: ['navigate-new', 'auto'] },
  };
}
