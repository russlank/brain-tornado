#!/usr/bin/env bash
# Builds the application and runs the Playwright tests in one folder of tests/ against the production
# build, in the Playwright image of the pinned version (browsers with their system libraries).
# Usage: scripts/browser-tests.sh browser|images|measure [arguments for `playwright test`]
# Set BROWSER_TESTS=local to use locally installed browsers.
set -euo pipefail
cd "$(dirname "$0")/.."
config="tests/${1:?browser, images or measure}/playwright.config.ts"
shift
# Without a commit, so that the pictures do not change with each one.
[ "$config" != tests/images/playwright.config.ts ] || export CI_COMMIT_SHA=
npm run build
if [ "${BROWSER_TESTS:-container}" = local ]; then
  exec npx playwright test --config "$config" "$@"
fi
version="$(node -p "require('@playwright/test/package.json').version")"
exec docker run --rm --ipc host --user "$(id -u):$(id -g)" -e HOME=/tmp -e CI -v "$PWD:/work" -w /work \
  "mcr.microsoft.com/playwright:v$version-noble" npx playwright test --config "$config" "$@"
