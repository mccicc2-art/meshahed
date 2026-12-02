#!/usr/bin/env bash
# Registry release 384 — task 709 on main 5cc1d028.
set -euo pipefail
test "$(git rev-parse HEAD)" = "5cc1d028f2d8e260a82b8d18b1882cc27191e21c" || { echo "base moved"; exit 1; }
tr -d '\n\r ' < /tmp/p/patches/r384-part-0 | base64 -d > /tmp/r384.xz
test "$(sha256sum < /tmp/r384.xz | cut -c1-64)" = "526dac09bcbe6ab27d2ad565bcb58c0102f5329b4aa9ee432b904e6edfad9682" || { echo "xz sha mismatch"; exit 1; }
xz -d -c /tmp/r384.xz > /tmp/r384.diff
test "$(sha256sum < /tmp/r384.diff | cut -c1-64)" = "da9c0969b699b1b260693dc3e74297be1ca3fb58b70918539785817e31113544" || { echo "diff sha mismatch"; exit 1; }
git apply --binary /tmp/r384.diff
git add -A
test "$(git write-tree)" = "0ce501c840d12e535333594e61e81edd8bd1f2f7" || { echo "tree mismatch"; exit 1; }
