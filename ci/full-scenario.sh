#!/usr/bin/env bash
set -euo pipefail
source_dir="$1"; ev="$2"; summary="$3"; group="$4"; division="$5"; strategy="$6"; seed="$7"; horizon="$8"; policy="$9"
root="$(cd "$(dirname "$0")/.." && pwd)"
id="$group-d$division-$strategy-$seed-s$horizon-$policy"
mkdir -p "$ev" "$summary"
controlled=0
if [ "$group" = P10 ] && [ "$strategy" = balanced ]; then
  controlled=1
  export AP3_P10_CONTROLLED_CHECKPOINT="$ev/checkpoint.json"
else unset AP3_P10_CONTROLLED_CHECKPOINT; fi
set +e
bash "$root/ci/scenario.sh" "$@"
natural=$?
if [ "$controlled" = 1 ]; then
  cd "$source_dir"
  export AP3_SOURCE_REVISION="$(git rev-parse HEAD)"
  rc=99; rv=99
  if [ "$natural" = 0 ] && [ -f "$AP3_P10_CONTROLLED_CHECKPOINT" ]; then
    node --import "$root/ci/tooling/node_modules/tsx/dist/loader.mjs" scripts/ap3-p10-controlled-recovery.ts "$AP3_P10_CONTROLLED_CHECKPOINT" "$ev/controlled" "$division" > "$ev/controlled.log" 2>&1
    rc=$?
    if [ "$rc" = 0 ]; then
      python3 "$root/ci/validate-controlled.py" "$ev" "$id" "$summary/$id.controlled-rv.json" > "$ev/controlled-rv.log" 2>&1
      rv=$?
    fi
  fi
  echo "$rc" > "$summary/$id.controlled.exit"; echo "$rv" > "$summary/$id.controlled-rv.exit"
  [ ! -f "$ev/controlled/report.json" ] || cp "$ev/controlled/report.json" "$summary/$id.controlled.json"
  (cd "$ev"; find . -type f ! -name SHA256SUMS-all -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS-all)
  [ "$rc" = 0 ] && [ "$rv" = 0 ] || exit 1
fi
exit "$natural"
