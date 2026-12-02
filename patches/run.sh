#!/usr/bin/env bash
# Registry release 383 — tasks 702..708 applied as one combined diff on main 5885cbd5.
set -euo pipefail
test "$(git rev-parse HEAD)" = "5885cbd51f66bc83800d7c429a2d8722b5544e29" || { echo "base moved"; exit 1; }
D=/tmp/p/patches
cat $D/r383-part-0 $D/r383-part-1 $D/r383-part-2 $D/r383-part-3 | tr -d '\n\r ' > /tmp/r383.b64
base64 -d /tmp/r383.b64 > /tmp/r383.xz
test "$(sha256sum < /tmp/r383.xz | cut -c1-64)" = "56aa58833a70c305fd567a0a7dd8d39c7091712bbc8efd7aa9866b5ba4410530" || { echo "xz sha mismatch"; exit 1; }
xz -d -c /tmp/r383.xz > /tmp/r383.diff
test "$(sha256sum < /tmp/r383.diff | cut -c1-64)" = "5febd3f179ef41c9af69ecd3c073fce4381a1e29c89d03a4d2e57675fdb7e55b" || { echo "diff sha mismatch"; exit 1; }
git apply --binary /tmp/r383.diff
git add -A
test "$(git write-tree)" = "581590cfbe50da754fe1c27381532ee10c17440d" || { echo "tree mismatch"; exit 1; }
