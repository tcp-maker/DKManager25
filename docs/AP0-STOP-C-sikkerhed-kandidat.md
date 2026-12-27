# AP0 STOP C – afhjulpet udviklingsdependency-kandidat (preflight)
27. december 2026. Godkendt STOP B-grundlag b626b86b32b93af9885756b675a89b3089e7267b. Separat gren work/ap0-ap1-ap2-security, kandidat 5e04b8a8c527daa29968a700aeb1490ffbfeb786. Ikke frigivelse, ikke fuld RV eller QA-godkendelse. AP3 udenfor.
 
## Metode
Eksakt package.json og lock fra godkendt revision verificeret mod RV01's hashes. Primære npm registry-metadata for kompatible ejerpakker: @capacitor/cli 8.7.1/8.7.2 afhænger af tar ^8.0.2; rimraf 6.1.4+ afhænger af nyere glob (6.1.6 kræver ^15.0.9), som igen kan benytte minimatch 11. Derfor er ingen override nødvendig. Lokalt, kopieret lock-træ (Node v24.24.0, npm 11.21.3): npm update --package-lock-only --ignore-scripts --no-audit --no-fund @capacitor/cli vite cross-spawn source-map-js glob minimatch postcss-selector-parser semver tar rimraf. Exit 0. Ingen force, ingen scripts, ingen manuel lock-redigering. Ny npm audit --package-lock-only --json samt --omit=dev, begge exit 0. Disse er lock-baserede resultater, ikke audit efter ren CI-installation i Node 22-miljø.

## Resultater
| Berørt pakke | Før | Kandidat |
|---|---:|---:|
| vite | 8.3.0 | 8.4.6 |
| cross-spawn | 7.0.6 | 7.1.2 |
| tar | 7.5.22 | 8.2.2 |
| source-map-js | 1.2.1 | 1.3.0 |
| glob | 13.0.6 | 15.0.16 |
| minimatch | 10.2.6 | 11.0.28 |
| postcss-selector-parser | 6.1.4 | 6.1.6 |
| semver | 7.8.5 | 7.8.6 |

Ejerpakker: @capacitor/cli 8.4.3→8.7.2 og rimraf 6.1.3→6.1.6 inden for oprindelige erklærede intervaller. 48 ændrede, tilføjede eller fjernede lock-poster, alle dev-only, inkl. Rolldown's platformsbindings og underafhængigheder. Netto 238→239 poster (uden root). Package.json byteidentisk, alle ikke-dev-lock-poster identiske; ingen nye overrides. Registrerede npm audit-pakkeposter 8→0; produktion 0→0. Kun package-lock.json ændret i GitHub diff. Kandidatlås SHA-256 be4bdf73f3a2607c27e99af10750cd011bbc1a9e4f56f964f0fa7de4ae283449, genberegnet fra præcis GitHub-blob. Foregående lock 4733d9910497214d6657ef8285867ebede36df72382db8d72faf2d4c11fb46d0. main uændret ved sammenligning.

Npm's valgte højeste kompatible minor-/patchversioner i de målrettede intervaller giver også transitive opdateringer. Ingen ubetinget sikkerhedsgaranti eller påstand om installeret/afprøvet produkt. Næste trin kun én relevant samlet CI-verifikation (Node 22): install, audit begge scopes, TypeScript, de ordinære 283 kontroller, webbuild med hash-afstemning samt Android-build/sync, native unit og lint mod AP1-forbehold. Bevar AP2's 60 historiske karrierer; vurder alene ny bred simuleringskørsel ved konkret ændret relevant mekanisme. Hvis buildbyte ændres, afklar relevante UI/gemme-/platformskontroller; ingen stiltiende accept. STOP C afventer rådatavalidering og brugeraccept; ingen offentlig promotion.

Privat preflight-råarkiv: 73.453 bytes, SHA-256 34c04772ec3123f66ed3b9613760567eec4ffd4bb752318cdb5bd6684e627b21; 32 filer inkl. checksummanifest, gamle/nye audit-JSON, lock-baseret compare, upstream metadata, exitkoder og revisionsafstemning.
