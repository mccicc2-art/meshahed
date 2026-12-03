#!/usr/bin/env bash
# Release 420 (registry task 754): T754 paid native build 1.15.0 as xz+base64 `git diff --binary` on 1f263efd (two parts)
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r420-0.b64" "$D/r420-1.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r420.patch
echo "34ac2b4ed50e9ba7aedd6a08b9b0da1b880b1d033c1634751d5a63fb17f641e5  /tmp/r420.patch" | sha256sum -c -
git apply --index /tmp/r420.patch
git status --short
