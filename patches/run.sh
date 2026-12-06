#!/usr/bin/env bash
# Release 446 (registry task 793): T793 iOS update gate on — MIN_VERSIONS.ios 1.15.0 + five What's New items; xz+base64 `git diff --binary` on 4da1645e
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r446-0.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r446.patch
echo "dd1f24f0a3d12a5a3a5ac4007033c7928ec98ee6e6d3a55ebb32996581399da6  /tmp/r446.patch" | sha256sum -c -
git apply --index /tmp/r446.patch
git status --short
