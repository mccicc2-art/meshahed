#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r359-part-* | base64 -d | xz -d > /tmp/d.patch
echo "35d9a720b314c6f03d3161ec1f6fda5affce7f616c22659aa731575c21853f01  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
