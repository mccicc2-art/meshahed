#!/usr/bin/env bash
# Release 439 (registry task 778): T778 iPad size pass — type scale in Text/Icon/Button/TextInput, settings sizes, small posters, reading width, studio r30 decisions, linking page «ج»; xz+base64 `git diff --binary` on fbe07401
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D/r439-0.b64" "$D/r439-1.b64" "$D/r439-2.b64" "$D/r439-3.b64" | tr -d '\n' | base64 -d | xz -d > /tmp/r439.patch
echo "fb46f1e702f10062739092ba45f2083ad1c53b31551a11f29e01c03775e1f428  /tmp/r439.patch" | sha256sum -c -
git apply --index /tmp/r439.patch
git status --short
