#!/usr/bin/env bash
# Release 418 (registry task 752): T752 iPad batch 3 as xz+base64 `git diff --binary` on fc556712 (two parts)
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r418-0.b64" "$D/r418-1.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r418.patch
echo "fd0a6bbe4417662b5e0735c7aab85ced1e908fd60c880073d2469e95e048d0bd  /tmp/r418.patch" | sha256sum -c -
git apply --index /tmp/r418.patch
git status --short
