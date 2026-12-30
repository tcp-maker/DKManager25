#!/usr/bin/env bash
# Execution adapter only. Test code, plan, limits and classification are in the verified bundle.
set -euo pipefail
source_dir="${1:?source}"; evidence="${2:?evidence}"; summary="${3:?summary}"; group="${4:?group}"; division="$5"; strategy="$6"; seed="$7"; horizon="$8"; policy="$9"
id="$group-d$division-$strategy-$seed-s$horizon-$policy"
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$evidence" "$summary"
cd "$source_dir"
rev="$(git rev-parse HEAD)"
test "$rev" = 062c2e75f3184a3d87e668ef6723a6e5ba038d19
test -z "$(git status --porcelain --untracked-files=no)"
loader="$root/ci/tooling/node_modules/tsx/dist/loader.mjs"
unset AP3_DIAGNOSTIC_REASON AP3_REFERENCE_SCENARIO_ID
export AP3_TEST_CONTRACT=ap3-final-v2.17-A-draft AP3_START_MODEL=A AP3_SCENARIO_ID="$id" AP3_RAW_DIR="$evidence/$id" AP3_SOURCE_REVISION="$rev"
test ! -e "$AP3_RAW_DIR"
printf '%s\n' "$rev" > "$evidence/source-revision.txt"
node -v > "$evidence/node-version.txt"
set +e
{ time -p node --expose-gc --import "$loader" scripts/ap3-economy-stress-v2.ts "$division" "$strategy" "$seed" "$horizon" nolegacy "$policy" > "$evidence/$id.log" 2>&1; } 2> "$evidence/$id.time"
r=$?; echo "$r" > "$evidence/$id.exit"; echo "$id runner exit $r"
if [ -f "$AP3_RAW_DIR/manifest-final.json" ]; then
 node --import "$loader" scripts/ap3-raw-audit-v2.ts "$AP3_RAW_DIR" "$evidence/$id.audit.json" > "$evidence/$id.audit.log" 2>&1; a=$?
else a=99; fi
echo "$a" > "$evidence/$id.audit.exit"; echo "$id audit exit $a"
if [ "$group" = P10 ]; then classifier=ap3-p10-evidence-v2.mjs; suffix=p10; else classifier=ap3-matrix-evidence-v2.12-zero-equity.mjs; suffix=matrix; fi
if [ "$r" = 0 ] && [ "$a" = 0 ]; then
 node "scripts/$classifier" scenario "$AP3_RAW_DIR" "$evidence/$id.audit.json" "$evidence/$id.$suffix.json" > "$evidence/$id.classifier.log" 2>&1; c=$?
else c=99; fi
echo "$c" > "$evidence/$id.classifier.exit"; echo "$id classifier exit $c"
set -e
for ext in exit audit.exit classifier.exit audit.json "$suffix.json" time; do
 if [ -f "$evidence/$id.$ext" ]; then cp "$evidence/$id.$ext" "$summary/"; fi
done
if [ -f "$AP3_RAW_DIR/manifest-final.json" ]; then sha256sum "$AP3_RAW_DIR/manifest-final.json" > "$summary/$id.manifest.sha256"; fi
(cd "$evidence"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
test "$r" = 0 && test "$a" = 0 && test "$c" = 0
