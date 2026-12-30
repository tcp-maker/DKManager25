#!/usr/bin/env bash
set -euo pipefail
source_dir="$1"; ev="$2"; division="$3"; seed="$4"
case "$division" in 0|1|2|3) :;; *) exit 2;; esac
case "$seed" in a|b|c) :;; *) exit 2;; esac
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ev"
cd "$source_dir"
rev="$(git rev-parse HEAD)"
test "$rev" = 497cbdc5847349a8e79e2c59bbc24ba56a62f5b8
test -z "$(git status --porcelain --untracked-files=no)"
loader="$root/ci/tooling/node_modules/tsx/dist/loader.mjs"
id="diagnostic-b1-risk-capital-d$division-cautious-$seed-s20"
reference="economy-d$division-cautious-ap3-material-v1-$seed-s20-legacy"
unset AP3_TEST_CONTRACT
export AP3_START_MODEL=A AP3_SCENARIO_ID="$id" AP3_RAW_DIR="$ev/$id" AP3_SOURCE_REVISION="$rev" AP3_REFERENCE_SCENARIO_ID="$reference" AP3_DIAGNOSTIC_REASON='Isolated risk-adjusted capital coverage; all four division cautious economies; baseline game and thresholds unchanged'
test ! -e "$AP3_RAW_DIR"
set +e
{ time -p node --expose-gc --import "$loader" scripts/ap3-economy-stress-v2.ts "$division" cautious "ap3-material-v1-$seed" 20 nolegacy legacy > "$ev/$id.log" 2>&1; } 2> "$ev/$id.time"
r=$?; echo "$r" > "$ev/$id.exit"
if [ -f "$AP3_RAW_DIR/manifest-final.json" ]; then node --import "$loader" scripts/ap3-raw-audit-v2.ts "$AP3_RAW_DIR" "$ev/$id.audit.json" > "$ev/$id.audit.log" 2>&1; a=$?; else a=99; fi
echo "$a" > "$ev/$id.audit.exit"
if [ "$r" = 0 ] && [ "$a" = 0 ]; then
 node scripts/ap3-b1-risk-capital-preview.mjs scenario "$AP3_RAW_DIR" "$ev/$id.audit.json" "$ev/$id.preview.json" "$reference" > "$ev/$id.classifier.log" 2>&1; c=$?
else c=99; fi
echo "$c" > "$ev/$id.classifier.exit"
set -e
echo "runner=$r audit=$a classifier=$c"
(cd "$ev"; find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS)
test "$r" = 0 && test "$a" = 0 && test "$c" = 0
