#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo 'fd33d25b33652f2aaf6a65ce3934a1a29005673c84a81d5517ee18d87275b916  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 98a2ca78b7b00f76bed4af87a62aa8b7aca29033
test "$(git -C "$target" rev-parse HEAD^{tree})" = 02d70c69a0e33e2ea9aeb182c0f134448d4ff0de
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
