#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD"
target="${1:?target required}"
echo '03801081db287fde674aa194014aa42adad49ef3753163febe3cd5ce8171d3e3  frozen-v214.bundle' | sha256sum -c -
git init -q "$target"
git -C "$target" fetch --no-tags "$root/frozen-v214.bundle" HEAD
git -C "$target" checkout -q --detach FETCH_HEAD
test "$(git -C "$target" rev-parse HEAD)" = 4f348693711e561c29fc8a14fedaa6b6c94d8f7f
test "$(git -C "$target" rev-parse HEAD^{tree})" = 2813b9a02a03c7704cd8a7d92515ec9a1d54796e
test -z "$(git -C "$target" status --porcelain --untracked-files=no)"
