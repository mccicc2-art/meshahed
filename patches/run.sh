#!/usr/bin/env bash
# Release 435 (registry task 773): T773 iPad discussion room — bigger posts, bigger portrait cover with the image raised, landscape header in the side column; xz+base64 `git diff --binary` on 70092cd9
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r435-0.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r435.patch
echo "d82409f875a5a61df3d02868f7fcfb1ad9434d3fbdc55cb277b3f3a993727823  /tmp/r435.patch" | sha256sum -c -
git apply --index /tmp/r435.patch
git status --short
