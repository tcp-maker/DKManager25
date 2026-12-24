#!/usr/bin/env bash
set -euo pipefail

# AP2.5: consolidated, reproducible stress checks; CI still runs the full suite.
npx tsc --noEmit
npx --yes tsx --test src/data/ap2*.test.ts
npm run build
