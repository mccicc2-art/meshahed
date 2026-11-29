#!/usr/bin/env bash
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"
cat "$D"/r363-part-* | base64 -d | xz -d > /tmp/d.patch
echo "e95e035448f26522f8e1cf6d628e0d90859c6a6c133d73f2edc8d48f1c964fa3  /tmp/d.patch" | sha256sum -c -
git apply --binary --whitespace=nowarn /tmp/d.patch
