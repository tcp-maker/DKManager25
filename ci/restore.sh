#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '16621fb373d16538bd98390d08a42b80782d631fc3eb55d9390ab08bd8f99066  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 4f9bb6c6c1091e80c5c1de0456bff04afad27d73
test "$(git -C "$target" rev-parse HEAD^{tree})" = a2162f87dfc9702381a44a7c6ff0b2a8f04eabcd
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
