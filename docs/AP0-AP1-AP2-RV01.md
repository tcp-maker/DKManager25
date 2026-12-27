# DKManager25 – AP0: AP1+AP2 RV01
27. december 2026 · Kumulativ overgangskontrol (STOP B). Revision b626b86b32b93af9885756b675a89b3089e7267b. **Teknisk PASS; releasebeslutning afventer.** Ingen ny kørsel i RV-trinnet, ingen AP3, ingen produktintegration eller udgivelse.

## 1. Kildehierarki
- [Godkendt AP1 f3ed8e4b](https://github.com/tcp-maker/DKManager25/commit/f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d); [AP1 CI 52101462494](https://github.com/tcp-maker/DKManager25/actions/runs/52101462494), job 161103132984; AP1 RV01's originalarkiv, praktisk isoleret preview og Android-artefakt 17972286558.
- [Godkendt isoleret AP2 05884da9](https://github.com/tcp-maker/DKManager25/commit/05884da950f5d951aee9d989067a713b40d787b6); [AP2 CI 52105726464](https://github.com/tcp-maker/DKManager25/actions/runs/52105726464), preflight job 161116903294, AP2 RV01 og [RV02](AP2-RV02-samlet-vurdering.md); brugeraccept [STOP A](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8121604549). Separat godkendt matrice (60/60 karrierer, 1.200 sæsoner, 26.400 ugentlige afregninger, 651.753 afledte kontroludførelser, 0 fundne afvigelser) bevares, ikke dobbeltregnet.
- [Kumulativ kandidat b626b86b](https://github.com/tcp-maker/DKManager25/commit/b626b86b32b93af9885756b675a89b3089e7267b) og [overgangsspecifikation](https://github.com/tcp-maker/DKManager25/blob/b626b86b32b93af9885756b675a89b3089e7267b/docs/AP0-AP1-AP2-overgangskontrol.md), [CI 52117192152](https://github.com/tcp-maker/DKManager25/actions/runs/52117192152), job 161153438062, artifact 17979501739: 25.979 bytes, SHA-256 7c63e9f00f1d6afc27635e5d1e1d38415eb3953aca828002f5e2e0b4d29bd61f.
- Original ZIP, 17 originale entries, GitHub-metadata, direkte hentet UTF-8-joblog, tidligere rålogudsnit/aktiver, uafhængige kildedigest og analyseprogram arkiveres særskilt. RV-programmet afstemmer råmaterialet uden at køre spillet.

## 2. Kontrolresultater og vurdering
| Kontrol | Resultat |
|---|---|
| Original artifact: SHA-256, byteantal, CRC og 17 entries | Matcher GitHub, alle udpakkede bytes afstemt |
| Samlet CI, typecheck, test, build og artifact upload | PASS |
| Testidentiteter | 283/283; 272 AP1 + 11 AP2, samme multiset af navne inkl. multiplicitet |
| Suiteidentiteter | 45/45; 42 AP1 + 3 AP2; samme multiset |
| Fejl/cancel/skip/todo | 0/0/0/0 |
| TAP artifact mod direkte joblog | Identisk linje for linje efter fjernelse af jobloggens tidsstempler |
| Ordinære testfiler | 33; dedikeret karrierefil bevidst separat, ikke udeladt fra samlet evidens |
| Kildehashes i CI manifest | 37/37 genberegnet fra præcis GitHub-revision; 2 ekstra AP2-kilder afstemt mod præflight, alle 7 AP2-præflight-kilder identiske |
| AP1→AP2→kumulativ diff | 8 tilføjede QA/CI/dok-filer + 2 CI/dok-ændringer; 0 produktfiler, uændret dependency lock |
| Kumulativ build-hash vs. AP1 APK | 7/7 webaktiver, inkl. hoved-JS/CSS, yderligere JS, ikon, HTML, manifest og service worker |
| Kumulativ build vs. tidligere AP1 browser-preview | 2/2 faktisk hentede hovedaktiver (JS/CSS) |
| Kumulativ gren og main | GitHub-sammenligning identisk med henholdsvis b626b86b og 419ddb32; ingen offentlig promotion |

CI-miljø: Node 22.24.0, npm 10.9.9. Det tidligere Node-engine mismatch for Capacitor CLI er adresseret i almindelig CI; AP2's 60 karrierer blev kørt under Node 20.19.6. Ingen påstand om genkørsel af disse på Node 22. Bevidst udskillelse af den parameterkrævende karrierefil fra generel testglobbing er en integrationstestkorrektion, ikke ændring af spilregler; AP2's separate matrix, harness og workflow er kildehash-identiske. De 283 ordinære kontroller og byteidentiske webbuild-hashes er dermed relevant evidens for kumulativ integration, uden at gentage uændret karrierematrice. Build-hashene er genereret af CI og afstemt mod de faktiske AP1-pakkede filer; den kumulative artifact indeholder ikke selve dist-bytes. Ingen ny fysisk mobiltest; tidligere AP1-forbehold fastholdes.

## 3. Særskilt dependency-sikkerhedsvurdering
Samme låste dependency-træ som AP1/AP2. Begge rå audit-JSON er læsbare, stderr tom; exitkode 1 (alle) og 0 (--omit=dev). npm rapporterer **8 berørte pakkeposter** (4 moderate, 2 high, 2 critical), og 0 i produktionsafhængigheds-audit. Pakkeposterne indeholder 41 advisory-entries, ikke nødvendigvis 41 forskellige sårbarheder/CVE'er. Alle berørte installerede pakker er markeret dev:true i den uafhængigt hashverificerede package-lock.json. Rå advisory-ID'er, links og versionsintervaller findes i npm-audit-all.json.

| Pakke, installeret | npm-alvorlighed | Omfang i lock |
|---|---|---|
| cross-spawn 7.0.6 | Critical | Indirekte, via @ionic/utils-subprocess; audit beskriver Windows-spawn-risici |
| vite 8.3.0 | Critical | Direkte udviklingsafhængighed; audit omfatter bl.a. netværkseksponeret dev-server |
| tar 7.5.22 | High | Indirekte via Capacitor CLI; audit omfatter arkivudpakning |
| source-map-js 1.2.1 | High | Indirekte via PostCSS |
| glob 13.0.6 | Moderate | Indirekte via rimraf |
| minimatch 10.2.6 | Moderate | Indirekte via glob |
| postcss-selector-parser 6.1.4 | Moderate | Indirekte via postcss-nested/tailwindcss |
| semver 7.8.5 | Moderate | Indirekte via Capacitor CLI |

Alle otte har ifølge audit fixAvailable=true; det er ikke bevis for sikker/kompatibel opdatering. Nul produktionsfund er ikke garanti for fravær af sårbarheder, fx i udviklings- eller buildværktøjer. Vite bruges i build; dev-serveren startes ikke i denne CI-kørsel. Ingen konkret udnyttelse eller faktisk eksponering er dokumenteret, og ingen fuld sikkerhedsaudit er udført. Ingen dependency-ændring eller automatisk npm audit fix foretages i RV. Anbefaling: behandl dependency-remediering som separat afgrænset risikospørgsmål, med prioritet for de to critical og to high fund; godkend først omfang. Opdater kun efter kontrolleret lock-diff, afgrænset regression/build og ny audit, før eventuel offentlig produktion. Undlad at udvide den tekniske STOP B til ubetinget sikkerhedsgodkendelse. Eventuel begrænset, autoriseret frigivelse af den revisionslåste QA-pakke er en særskilt risikoaccept, ikke offentlig promotion.

## 4. AP0-beslutningsport
- STOP A: isoleret AP2 allerede godkendt med materielle A10-forbehold (betydelig likviditetsakkumulation, ingen naturlige lån/konkurser; ikke endelig balancekalibrering eller kausalt akademiafkast). Bevar.
- STOP B: kumulativ teknisk verifikation og rådatavalidering **PASS**; klar til samlet brugeraccept af det konkrete evidensgrundlag, inkl. ovenstående sikkerhedsforbehold.
- STOP C: separat beslutning om kumulativ frigivelse efter accept, med eksplicit afklaring af risikohåndtering. Ingen deployment eller offentlig produktion foretaget; de låste AP1/AP2-revisioner bevares.
- AP3 forbliver parkeret, til AP0 har gennemført STOP C. Ingen gentest uden ændret forudsætning eller konkret beslutningsbehov.

Primær evidens: ovenstående revisionsbundne GitHub-kilder og originalt CI-arkiv; privat RV-arkiv samler de rå bytes og reproducerbare afstemninger. Rådata og afledt analyse holdes adskilt.

Privat råarkiv: 456.652 bytes; SHA-256 `845286b82e9747a3cb10a353f560e6d98666ba3ed5d04bbb2662bf3e7bd99b52`. Original artifact og 50 arkiventries inkl. filmanifest, afstemningsprogram og resultat. Gemning af privat arkiv bekræftet.
