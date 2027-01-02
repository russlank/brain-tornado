#!/usr/bin/env bash
# Builds the files of a release into dist/release/. With a tag as argument, such as v0.1.0, it first checks
# that the tag belongs to the files.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p "require('./package.json').version")"
[ $# -eq 0 ] || node scripts/check-release.ts "$1"
out=dist/release
rm -rf "$out"
app="$out/brain-tornado-app-$version"
mkdir -p "$app"
npm run build
cp -r dist/app/. LICENSE "$app"
# Fixed order, owner and time, so that the same files always give the same archive.
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime='1980-01-01 00:00Z' \
  -C "$out" -c "brain-tornado-app-$version" | gzip -n >"$app.tar.gz"
rm -r "$app"
npm pack --silent --pack-destination "$out"
npm run build:vscode
cp "dist/brain-tornado-vscode-$version.vsix" "dist/brain-tornado-mcp-$version.mjs" "$out"
cd "$out"
sha256sum -- *.tar.gz *.tgz *.vsix *.mjs >SHA256SUMS
cat SHA256SUMS
