#!/usr/bin/env bash
# Builds the application and runs the browser tests against the production build, in the
# Playwright image of the pinned version (browsers with their system libraries).
# Set BROWSER_TESTS=local to use locally installed browsers. Arguments go to `playwright test`.
set -euo pipefail
cd "$(dirname "$0")/.."
npm run build
if [ "${BROWSER_TESTS:-container}" = local ]; then
  exec npx playwright test "$@"
fi
version="$(node -p "require('@playwright/test/package.json').version")"
exec docker run --rm --ipc host --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI -v "$PWD:/work" -w /work \
  "mcr.microsoft.com/playwright:v$version-noble" npx playwright test "$@"
