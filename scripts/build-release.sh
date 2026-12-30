#!/usr/bin/env bash
# Builds the files of a release into release/. With a tag as argument, such as v0.1.0, it first checks
# that the tag belongs to the version in package.json.
set -euo pipefail
cd "$(dirname "$0")/.."
version="$(node -p "require('./package.json').version")"
if [ $# -gt 0 ] && [ "$1" != "v$version" ]; then
  echo "The tag $1 does not match version $version in package.json." >&2
  exit 1
fi
rm -rf release
app="release/brain-tornado-app-$version"
mkdir -p "$app"
npm run build
cp -r dist/. LICENSE "$app"
# Fixed order, owner and time, so that the same files always give the same archive.
tar --sort=name --owner=0 --group=0 --numeric-owner --mtime='1980-01-01 00:00Z' \
  -C release -c "brain-tornado-app-$version" | gzip -n >"$app.tar.gz"
rm -r "$app"
npm pack --silent --pack-destination release
cd release
sha256sum -- *.tar.gz *.tgz >SHA256SUMS
cat SHA256SUMS
