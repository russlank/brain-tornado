#!/usr/bin/env bash
# Packs the library as npm would publish it and uses the packed files in a separate project: the
# embedding example must compile and bundle, and documents must work in Node.js without a browser.
set -euo pipefail
cd "$(dirname "$0")/.."
# Below node_modules, so that the project finds the dependencies of the library without a download.
project=node_modules/.tmp/consumer
installed="$project/node_modules/brain-tornado"
rm -rf "$project"
mkdir -p "$installed"
npm pack --silent --pack-destination "$project" >/dev/null
tar -xzf "$project"/brain-tornado-*.tgz -C "$installed" --strip-components=1
cp examples/embedding/* "$project"

cat >"$project/tsconfig.json" <<'JSON'
{
  "compilerOptions": {
    "target": "ES2023",
    "lib": ["ES2023", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noEmit": true,
    "types": []
  },
  "files": ["main.ts"]
}
JSON
npx tsc -p "$project"
npx vite build "$project" --logLevel warn

cat >"$project/headless.mjs" <<'JS'
import assert from 'node:assert/strict';
import { createSession, jsonCodec, markdownCodec } from 'brain-tornado';

const decoded = markdownCodec.decode('# Plan\n\n- One\n- Two\n');
assert.ok(decoded.ok);
const opened = createSession(decoded.document.toData());
assert.ok(opened.ok);
const { session } = opened;
const { rootId } = session.document;
assert.ok(session.execute({ type: 'add-child', parentId: rootId, node: { title: 'Three' } }).ok);
const saved = jsonCodec.encode(session.document);
assert.ok(saved.ok);
const reopened = jsonCodec.decode(saved.text);
assert.ok(reopened.ok);
assert.deepEqual(reopened.document.childrenOf(rootId).map(({ title }) => title), ['One', 'Two', 'Three']);
JS
node "$project/headless.mjs"
echo 'The packed library works in a separate project.'
