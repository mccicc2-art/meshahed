#!/usr/bin/env bash
# Release 422 (registry task 756): T756 sign-in poster wall fills the iPad portrait screen, as xz+base64 `git diff --binary` on bcd5a1aa
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r422-0.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r422.patch
echo "fcbe01dd91401169a0791898b67fc5f421f6cf1c037598d4d5adc3d7da70e457  /tmp/r422.patch" | sha256sum -c -
git apply --index /tmp/r422.patch
git status --short
