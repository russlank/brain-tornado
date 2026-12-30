#!/bin/sh
# Checks that Docker Compose accepts the examples in deploy/compose in each of their three uses.
# Needs only the Docker command, not a Docker server.
set -eu
cd "$(dirname "$0")/../deploy/compose"
export BRAIN_TORNADO_HOST=ideas.example.com
render() { docker compose --env-file .env.example "$@" config; }
expect() { printf '%s' "$1" | grep -qF -- "$2" || { echo "Missing: $2" >&2; exit 1; }; }

plain="$(render -f compose.yaml)"
expect "$plain" 'host_ip: 127.0.0.1'
expect "$plain" 'image: docker.io/russlank/brain-tornado:'
expect "$(render -f compose.yaml -f compose.build.yaml)" 'dockerfile: deploy/docker/Dockerfile'
traefik="$(render -f compose.yaml -f compose.traefik.yaml)"
# shellcheck disable=SC2016 # Backticks belong to the rule of Traefik.
expect "$traefik" 'Host(`ideas.example.com`)'
if printf '%s' "$traefik" | grep -q 'published:'; then
  echo 'Behind Traefik, the application must not have a port of its own.' >&2
  exit 1
fi
echo 'The Compose examples are valid.'
