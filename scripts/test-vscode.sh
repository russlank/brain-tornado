#!/usr/bin/env bash
# Builds the extension, installs it in a real VS Code and uses it there. The first run downloads that
# VS Code to dist/. Arguments go to `playwright test`.
# Set VSCODE_VERSION for another version, and BROWSER_TESTS=local to run without the container.
set -euo pipefail
cd "$(dirname "$0")/.."
version="${VSCODE_VERSION:-1.151.1}"
export VSCODE_FOLDER="dist/vscode-$version"
npm run build:vscode
if [ ! -x "$VSCODE_FOLDER/code" ]; then
  echo "Downloading VS Code $version ..."
  case "$(uname -m)" in aarch64 | arm64) system=linux-arm64 ;; *) system=linux-x64 ;; esac
  rm -rf "$VSCODE_FOLDER" && mkdir -p "$VSCODE_FOLDER"
  node -e 'fetch(process.argv[1]).then(async (r) => { if (!r.ok) throw new Error(`${r.status}`); await require("node:fs/promises").writeFile(process.argv[2], r.body); })' \
    "https://update.code.visualstudio.com/$version/$system/stable" "$VSCODE_FOLDER.tar.gz"
  tar -xzf "$VSCODE_FOLDER.tar.gz" -C "$VSCODE_FOLDER" --strip-components 1
  rm "$VSCODE_FOLDER.tar.gz"
fi
test=(npx playwright test --config tests/vscode/playwright.config.ts "$@")
if [ "${BROWSER_TESTS:-container}" = local ]; then
  exec "${test[@]}"
fi
image="mcr.microsoft.com/playwright:v$(node -p "require('@playwright/test/package.json').version")-noble"
exec docker run --rm --init --ipc host --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI -e VSCODE_FOLDER \
  -e DOCS_IMAGES -v "$PWD:/work" -w /work "$image" "${test[@]}"
