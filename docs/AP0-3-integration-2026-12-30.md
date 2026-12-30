# AP0:3 V2.17 – integration gate
30. december 2026. Cumulative approval: https://github.com/tcp-maker/DKManager25/commit/275affb77f70e4b1d2a94e672c924580a8431f5d.
Approved test source: 062c2e75f3184a3d87e668ef6723a6e5ba038d19; approved product source: 0133373591b7b23c9f725e4df6221c75c5adadea.
Original CI: AP3 52781037625; AP0:3 52796430924. No diagnostic source bundles, logs or raw datasets are deployed.
Current main base: 419ddb32db46289b39b23fab0196949369ed6c9e. Candidate's remote baseline diverges (11 commits ahead, 94 behind relative to main). Integration overlays only the 124 approved source/test/build files, preserving all other main files, including its revenue audit helper, prior tests, docs, workflows and android files.
The retained AI test is adapted to approved current API, age 40 retirement and club-scoped identity; it also checks unavailable identities and natural XI coverage. No gameplay source changes beyond the already approved product tree. CI's ordinary test discovery excludes both parameterized career tests and includes existing src/lib tests; its original 60-career PR gate is retained. The approved natural-start AP2 matrix has already been executed 60/60 on identical source. Local typecheck passed, 13/13 retained test checks passed, one old full career smoke test passed. Machine-readable approved blob manifest is adjacent.
**Integration still pending remote verification; no merge or release authorization from this record.** Candidate deployment and migration/rollback checks are separate from physical mobile test and production release.

