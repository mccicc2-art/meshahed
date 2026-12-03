#!/usr/bin/env bash
# Release 401 (registry task 732): T732 iPad stage 3d remainder as xz+base64 `git diff --binary` on 5d2c65a5
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r401-part-0.b64" | base64 -d | xz -d > /tmp/r401.patch
echo "d24c390d8726b02bf5cf7b51955b9ba68ac6d203a0c4bdbb7835821d77450cc5  /tmp/r401.patch" | sha256sum -c -
git apply --index /tmp/r401.patch
git status --short
