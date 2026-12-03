#!/usr/bin/env bash
# Release 415 (registry task 749): T749 iPad batch 1 as xz+base64 `git diff --binary` on 04eb7da1
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r415-part-0.b64" | base64 -d | xz -d > /tmp/r415.patch
echo "25b91157667c314850dee3f3a3d37f227262415a695eae1997d4ff353d68f509  /tmp/r415.patch" | sha256sum -c -
git apply --index /tmp/r415.patch
git status --short
