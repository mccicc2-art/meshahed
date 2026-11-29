#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r365-part-* | base64 -d | xz -d > /tmp/d.patch
echo "91fbec0be98b8d611f607da1dacea8bc31dedf46a8b9556a229fe06b26e543f7  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
