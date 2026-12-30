#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo 'b03e53dba3d06ade3173f9f8336f2e091fff386b8b44749a1b6a51ae0aca60ea  pilot.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/pilot.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 31b555cb129a1d9bf08a101dbabd60ce88d995a9
test "$(git -C "$target" rev-parse HEAD^{tree})" = c8276e2acf0bc729184b05d703f48ae28364092a
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
