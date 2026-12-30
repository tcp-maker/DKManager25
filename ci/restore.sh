#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '371cad037d47f253cb95bc15186a759968f88e016c443304b5b032365bd73281  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = e7bdc165f9a3aa40deab55981058bda2b3c6070b
test "$(git -C "$target" rev-parse HEAD^{tree})" = a6487e6f34b0b3f1ec3f06bc2edcf399e08647b1
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
