#!/usr/bin/env bash
# Release 397 (registry task 726): T726 iPad stage 2 as xz+base64 `git diff --binary` on 7e422671
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r397-part-0.b64" | base64 -d | xz -d > /tmp/r397.patch
echo "33e7a873f6b0da3e57f622cac1287a1503f908248974c047cdb98265a0522355  /tmp/r397.patch" | sha256sum -c -
git apply --index /tmp/r397.patch
git status --short
