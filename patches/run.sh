#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r368-part-* | base64 -d | xz -d > /tmp/d.patch
echo "56314bfd85cd2b7dc87855b172aad8e715d50f6c9db1c73022a227a196d1c00e  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
