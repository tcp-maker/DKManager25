#!/usr/bin/env bash
set -euo pipefail
source_dir="$1"; ev="$2"; division="$3"
case "$division" in 0|1|2|3) :;; *) exit 2;; esac
root="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ev"
export AP3_P10_CONTROLLED_CHECKPOINT="$ev/checkpoint.json"
set +e
bash "$root/ci/scenario.sh" "$source_dir" "$ev/natural" "$ev/summary" P10 "$division" balanced ap3-material-v1-p10 6 legacy
natural=$?
echo "$natural" > "$ev/natural.exit"
cd "$source_dir"
export AP3_SOURCE_REVISION="$(git rev-parse HEAD)"
if [ "$natural" = 0 ] && [ -f "$AP3_P10_CONTROLLED_CHECKPOINT" ]; then
  node --import "$root/ci/tooling/node_modules/tsx/dist/loader.mjs" scripts/ap3-p10-controlled-recovery.ts "$AP3_P10_CONTROLLED_CHECKPOINT" "$ev/controlled" "$division" > "$ev/controlled.log" 2>&1
  controlled=$?
else controlled=99; fi
echo "$controlled" > "$ev/controlled.exit"
set -e
echo "natural=$natural controlled=$controlled"
(cd "$ev"; find . -type f ! -name SHA256SUMS-all -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS-all)
test "$natural" = 0 && test "$controlled" = 0
