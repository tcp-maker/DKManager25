#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '863474eca133958dfd3a533d0add0d69cb898c2d431577b65c10673c2d373d98  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = ec408fb48dafcef717d815ae0a3e10e7b76b3967
test "$(git -C "$target" rev-parse HEAD^{tree})" = cb419e758bebc1d26ea651fe28a31c44e4fa542a
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
