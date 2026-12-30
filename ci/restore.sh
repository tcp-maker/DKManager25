#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '54ddb0e3756855fe01e88c6c5218ea2904334548c29235ebd86b0698fa4c33c0  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 062c2e75f3184a3d87e668ef6723a6e5ba038d19
test "$(git -C "$target" rev-parse HEAD^{tree})" = dc587dd8b70aecc5d68aa2a21539a46577ada443
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
