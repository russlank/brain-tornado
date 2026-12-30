#!/bin/sh
# Checks the Kubernetes example against the official schemas. Needs kubectl and kubeconform, and the
# network for the schemas. Never contacts a cluster.
set -eu
cd "$(dirname "$0")/../deploy/kubernetes/overlays/example"
result="$(kubectl kustomize .)"
printf '%s\n' "$result" | kubeconform -strict -summary -kubernetes-version 1.33.0
if printf '%s' "$result" | grep -qw HOST; then
  echo 'The overlay does not set every host name.' >&2
  exit 1
fi
printf '%s' "$result" | grep -qE 'image: docker.io/russlank/brain-tornado:[0-9]' || { echo 'The image has no version.' >&2; exit 1; }
echo 'The Kubernetes example is valid.'
