#!/usr/bin/env bash
set -eu
source_dir="$1"; evidence="$2"
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$evidence"
cd "$source_dir"
loader="$root/ci/tooling/node_modules/tsx/dist/loader.mjs"
set +e
node --import "$loader" --test src/data/*.test.ts scripts/*.test.ts scripts/*.test.mjs > "$evidence/unit.log" 2>&1
echo $? > "$evidence/unit.exit"
npm run build > "$evidence/build.log" 2>&1
echo $? > "$evidence/build.exit"
for mode in ai commercial stadium; do
 node --import "$loader" scripts/ap3-material-individual.ts "$mode" "$evidence/individual-$mode.json" > "$evidence/individual-$mode.log" 2>&1
 echo $? > "$evidence/individual-$mode.exit"
done
set -e
(cd "$evidence"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
for result in "$evidence"/*.exit; do test "$(cat "$result")" = 0 || exit 1; done
