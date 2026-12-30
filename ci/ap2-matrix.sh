#!/usr/bin/env bash
set -euo pipefail
source_dir="$1"; evidence="$2"; batch="$3"
[[ "$batch" =~ ^([0-9]|10|11)$ ]] || exit 2
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$evidence"
cd "$source_dir"
rev="$(git rev-parse HEAD)"
test "$rev" = 4f9bb6c6c1091e80c5c1de0456bff04afad27d73
test -z "$(git status --porcelain --untracked-files=no)"
loader="$root/ci/tooling/node_modules/tsx/dist/loader.mjs"
printf '%s\n' "$rev" > "$evidence/source-revision.txt"
failed=0
for ((index=batch*5;index<(batch+1)*5;index++)); do
  out="$evidence/index-$index"; mkdir -p "$out"
  export AP2_CAREER_INDEX="$index" AP2_RAW_DIR="$out" GITHUB_SHA="$rev"
  set +e
  node --expose-gc --import "$loader" --test src/data/ap2CareerMatrix.test.ts > "$out/test.log" 2>&1
  rc=$?
  set -e
  echo "$rc" > "$out/test.exit"
  echo "AP2_CAREER_INDEX=$index exit=$rc"
  if [ "$rc" != 0 ]; then failed=1; fi
done
(cd "$evidence"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
exit "$failed"
