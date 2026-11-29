#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r360-part-* | base64 -d | xz -d > /tmp/d.patch
echo "ae149f23814027cc3a2ce1360bbcf20495c108df9da34b12a62be917e530a6e6  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
