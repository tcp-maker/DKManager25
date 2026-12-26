# AP3 R2 – isolated root cause diagnosis
Date: 2026-12-26. Base: a43288daaed8fafa6d1b084fbb54d8cb479b3d27. Reference run: 51887251397. Issue #106.

The two parent tracks remain R2-A (recruitment/finance) and R2-B (test model versus actual starting-lineup contract). A has two separately testable mechanisms. No change to R1–R4 identities.

| Undertest | Controlled variable | Evidence scope |
|---|---|---|
| A1 | Natural chain gap at the recruitment headcount target; alternative admits a missing chain only below capacity | Identifies a sufficient guard-level mechanism, not proof of an eligible historical GK. The simulated candidate passes independent market, reserve and sustainability constraints. |
| A2 | Fixed reserve on emergency purchase, with wage ceiling, age, headcount and 26-week loss coverage independently retained | Shows reserve can independently block. FC Helsingør state anchors cash/net/headcount, but candidate prices and wages are hypothetical. Candidate-specific telemetry/replay needed. |
| B | Actual GameContext kickoff vs extracted natural-position and 11-player reference harness gates | User requires 4–11 distinct eligible starters, one occupied tactical slot each GK/DF/MF/FW; a field player in GK is permitted with the existing penalty. A missing natural position is a separate balance measure. |

Reference predicates are extracted unchanged from the consolidated stress harness. Counterfactuals are tests only and are never called by the career harness or game. No changes to src/, economic policy, earlier running branch, main or deployment. Passing the new tests establishes mechanism evidence, not correction of a historical career or AP3 acceptance. Compare historical candidate-level market selection, forecast, age and pricing next; use one remedy at a time; replay failing cases; subsequently execute the entire AP3 suite independently. No merge or release without explicit approval and AP0 cumulative release-order gate.

A1/A2 local Node 24: 11/11 assertions in named controls (5 A1 test cases, 6 A2 test cases); B requires actual repository dependencies and is verified in its GitHub job. The 11 are named tests, each may contain multiple assertions.
