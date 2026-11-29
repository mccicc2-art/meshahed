#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r355-part-* | base64 -d | xz -d > /tmp/d.patch
echo "7d10e13ee823d11b98d38738552614ccb75315d36e3b63ab11d1d82a08fd6ae1  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
