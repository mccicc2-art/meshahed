#!/usr/bin/env bash
# Release 400 (registry task 730): T730 iPad stage 3d as xz+base64 `git diff --binary` on c4858023
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r400-part-0.b64" | base64 -d | xz -d > /tmp/r400.patch
echo "73246ed734f76e34e4ec91bac8523307de69d6223c95b861d2daf3e653260168  /tmp/r400.patch" | sha256sum -c -
git apply --index /tmp/r400.patch
git status --short
