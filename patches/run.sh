#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r362-part-* | base64 -d | xz -d > /tmp/d.patch
echo "2a5c08b12b561c20c668eff0455dba48bea9955a15488aaeb9dab0d6a41cc80a  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
