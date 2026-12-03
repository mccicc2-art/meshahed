#!/usr/bin/env bash
# Release 398 (registry task 728): T728 iPad stage 3a+3b as xz+base64 `git diff --binary` on 6b90e1fc
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r398-part-0.b64" | base64 -d | xz -d > /tmp/r398.patch
echo "f9cc6202d1936e722d7b28dcc9c43e15b45bc070f245243e2f536fcc1ac9675a  /tmp/r398.patch" | sha256sum -c -
git apply --index /tmp/r398.patch
git status --short
