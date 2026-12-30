#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '4e19f52913d869235334335f0cbbafa289924426641fb32ab1e22be756143510  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 497cbdc5847349a8e79e2c59bbc24ba56a62f5b8
test "$(git -C "$target" rev-parse HEAD^{tree})" = 0cae77bbcf3a515fc41e1bd4007c28540cefedd7
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
