#!/usr/bin/env bash
# Release 399 (registry task 729): T729 iPad stage 3c as xz+base64 `git diff --binary` on d11d7035
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
tr -d '\n' < "$D/r399-part-0.b64" | base64 -d | xz -d > /tmp/r399.patch
echo "e78345e3a685798f010313b6350a8b26a21902222ca7b5d67f314ffcddc87cb6  /tmp/r399.patch" | sha256sum -c -
git apply --index /tmp/r399.patch
git status --short
