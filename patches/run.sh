#!/usr/bin/env bash
# Release 417 (registry task 751): T751 phone list fan + search lists removed + iPad search grids + pending follow requests, as xz+base64 `git diff --binary` on 92355f66 (two parts)
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r417-0.b64" "$D/r417-1.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r417.patch
echo "dfdd2560bf62d8558aab7e4204e1afd3b8ba2c65ec76e56307f73e8d80d0ee87  /tmp/r417.patch" | sha256sum -c -
git apply --index /tmp/r417.patch
git status --short
