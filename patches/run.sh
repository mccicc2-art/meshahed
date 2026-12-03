#!/usr/bin/env bash
# Release 419 (registry task 753): T753 iPad batches 4+5 as xz+base64 `git diff --binary` on 98281164 (four parts)
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r419-0.b64" "$D/r419-1.b64" "$D/r419-2.b64" "$D/r419-3.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r419.patch
echo "6f2df7690c09d3cdc815c34496eec7d16fb9d76daba5502ad6bffb1f46fd97aa  /tmp/r419.patch" | sha256sum -c -
git apply --index /tmp/r419.patch
git status --short
