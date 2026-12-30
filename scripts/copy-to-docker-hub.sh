#!/bin/sh
# Copies the image of a release from the project's registry to Docker Hub, with all tags in
# dist/image-tags. Nothing is built again, so both have the same image. Previews stay in the
# project's registry.
# Usage: scripts/copy-to-docker-hub.sh <Git tag>
# Needs the Docker command with buildx, but no Docker server.
set -eu
version="${1:?Git tag}"
version="${version#v}"
source="${SOURCE_REPOSITORY:-registry.digixoil.se/brain-tornado}"
target="${TARGET_REPOSITORY:-docker.io/russlank/brain-tornado}"
case "$version" in
  *-*) echo "$version is a preview and is not copied."; exit 0 ;;
esac
[ "$(head -n 1 dist/image-tags)" = "$version" ] || { echo "dist/image-tags is not for $version." >&2; exit 1; }

printf '%s' "${SOURCE_PASSWORD:?}" | docker login -u "${SOURCE_USERNAME:?}" --password-stdin "${source%%/*}"
printf '%s' "${DOCKERHUB_TOKEN:?}" | docker login -u "${DOCKERHUB_USERNAME:?}" --password-stdin "${target%%/*}"

set --
while read -r tag; do set -- "$@" --tag "$target:$tag"; done <dist/image-tags
docker buildx imagetools create "$@" "$source:$version"

digest() { docker buildx imagetools inspect "$1" --format '{{json .Manifest.Digest}}'; }
[ "$(digest "$source:$version")" = "$(digest "$target:$version")" ] || { echo 'The copy differs.' >&2; exit 1; }
echo "Copied $version to $target."
