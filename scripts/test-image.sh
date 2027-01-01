#!/usr/bin/env bash
# Builds the container image, starts it with the Compose example and runs the browser tests of the
# application against it. Arguments go to `playwright test`, for example --project=app-firefox.
set -euo pipefail
cd "$(dirname "$0")/.."
export BRAIN_TORNADO_IMAGE=brain-tornado BRAIN_TORNADO_VERSION=test BRAIN_TORNADO_PORT="${PORT:-18080}"
compose() {
  docker compose -p brain-tornado-test -f deploy/compose/compose.yaml -f deploy/compose/compose.build.yaml "$@"
}
trap 'compose down' EXIT
# The tests for installing also put the built files on servers of their own.
npm run build
compose up --build --detach --wait
version="$(node -p "require('@playwright/test/package.json').version")"
[ $# -gt 0 ] || set -- --project=app-chromium
# In the network of the container, so that the address is localhost, as recovery needs it.
docker run --rm --ipc host --user "$(id -u):$(id -g)" -e HOME=/tmp -e APP_URL=http://127.0.0.1:8080 \
  --network "container:$(compose ps -q app)" -v "$PWD:/work" -w /work \
  "mcr.microsoft.com/playwright:v$version-noble" \
  npx playwright test --config tests/browser/playwright.config.ts "$@"
