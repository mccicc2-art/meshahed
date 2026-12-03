#!/usr/bin/env bash
# Release 416 (registry task 750): T750 iPad batch 2 as xz+base64 `git diff --binary` on 3ff67452 (two parts)
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r416-a.b64" "$D/r416-b.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r416.patch
echo "e3489d4dc9535154c7cf0f39f082d54766e6da856582c5156889b2a6c64ea9e3  /tmp/r416.patch" | sha256sum -c -
git apply --index /tmp/r416.patch
git status --short
