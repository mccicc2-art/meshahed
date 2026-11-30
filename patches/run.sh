#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r370-part-* | base64 -d | xz -d > /tmp/d.patch
echo "67489613815a99de50fcf93e58f1b2ee8e3114ae1b45c0dd81c0fda285a8b1f1  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
