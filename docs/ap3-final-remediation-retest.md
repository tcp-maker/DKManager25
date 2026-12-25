# AP3 – final remediation and retest gate (draft)

Status: PREPARATION ONLY. No integration into main. Do not mark as passed until fresh logs from this branch prove each condition.

## Baseline
- Prior K9/P10 run 51827045129: 14 successful jobs; P1-P9, K1-K9 and P10_1..9 PASS within documented limits.
- Prior economy run 51831121390: 12 successful scenario jobs across 4 divisions and 3 strategies, 5/10/20 seasons.
- Successful workflow jobs do not prove that backup writes succeeded or that long-term balance is acceptable.

## R1 Storage reliability (blocking)
- Reproduce 5 MiB quota overflow in 20-season scenarios, record primary vs backup rejected writes, final game state size, and ability to restore latest usable snapshot.
- Acceptance: no silent loss of the latest restorable career; explicit quota error classification; backup restore and save/reload assertions must be verified even after quota pressure. If primary or backup persistence cannot be guaranteed, fail R1.

## R2 Squad balance (blocking)
- Diagnose the balanced scenario ending with seven players despite high cash/equity; collect roster per season, available market players, recruitment windows, position coverage and affordability.
- Acceptance: explicitly explain shortages; enforce or verify minimum playable squad policy for financially solvent clubs, with deterministic regression.

## R3 Economic accumulation (analytical)
- Produce season-by-season cash/equity/debt, revenue, wages, stadium cost/capacity, transfers, investment and squad size by division and strategy.
- Acceptance: distinguish actual accounting defect from tuning issue; report excessive accumulation and assumptions. Do not claim optimal balance from success status alone.

## R4 U2 stadium integration (blocking for full AP3)
- Review draft PR #104 against implemented stadium capacity/pricing, user-approved 500-2500 seat increments and integration points.
- Acceptance: documented implementation scope, unit/integration tests, and explicit status; unfinished draft is not final AP3.

## Final test gate
1. Targeted tests R1-R4 on this isolated branch after code changes.
2. Full 4 divisions x 3 strategies x 5/10/20-season audit, plus K1-K9/P10_1..9 regression.
3. Typecheck, unit tests, production build and save/restore stress tests.
4. Review all failures, quota warnings and test artifacts; report remaining limitations.
5. Consolidated AP3 decision by user before any main merge.

Do not treat this document or its commit as a test execution or approval.
