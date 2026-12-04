#!/usr/bin/env bash
# Release 421 (registry task 755): T755 iPad list cards «ب١» everywhere + members board gap, as xz+base64 `git diff --binary` on 8d7ce2c3
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r421-0.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r421.patch
echo "bcf33567afb28539c4befd54fcfe78004bf1db3269959752672790b6376594fd  /tmp/r421.patch" | sha256sum -c -
git apply --index /tmp/r421.patch
git status --short
