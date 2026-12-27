# AP0 – STOP C: RV01, sikkerhedskandidat AP1+AP2
27. december 2026 · Teknisk rådatavalidering: **PASS**. Frigivelsesport: **ÅBEN – afventer målrettet praktisk browserkontrol og særskilt accept**.

## 1. Afgrænsning og kildegrundlag
- Godkendt STOP B: [b626b86b32b93af9885756b675a89b3089e7267b](https://github.com/tcp-maker/DKManager25/commit/b626b86b32b93af9885756b675a89b3089e7267b).
- Sikkerhedskandidat: [abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a](https://github.com/tcp-maker/DKManager25/commit/abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a), work/ap0-ap1-ap2-security.
- [GitHub CI 52142950933](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933), begge jobs success: [web](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933/job/161235918910), [Android](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933/job/161236279717).
- Originale joblogs, 4 komplette originale ZIP-artefakter (45 poster), GitHub-metadata, rå rapporter, kildehashes og referencefiler i privat råarkiv. Selvstændig deterministisk genberegning: audit.py, audit-results.json, audit-output.txt. SHA-256-manifest inkluderet.
- Ændringsområde fra STOP B: package-lock.json (48 ændrede udelukkende dev-lock-poster) og separat CI-workflow. Nul ændrede produktionslock-poster, package.json og produktkilde uændret. Ingen AP3.

## 2. Kontrolresultater
| Kontrol | Resultat |
|---|---|
| CI-jobs | 2/2 success; typecheck, webbuild og Android Gradle bestået |
| Originale ZIP-artefakter | 4/4 SHA-256, længder og CRC stemmer; 45 poster |
| Rå TAP | 283/283 tests, 45/45 suiter; 0 fejl, skip, cancel, todo |
| Testidentitet | Samme multiset af navngivne tests/suiter som STOP B; rå TAP afstemt mod joblog |
| Kildehashes | 39/39; 37 tidligere uafhængigt hashverificerede uændrede kilder, 2 nyhentede kilder fra revision |
| AP2 | Alle 7 præflight-kildehashes bevaret; tidligere godkendt 60/60 karrierer, 1.200 sæsoner, 651.753 afledte kontroller; ikke kørt om |
| Installeret npm audit | Begge scopes exit 0: 0 fund i alle og 0 i produktion; tidligere 8/0 |
| Web/Android | 7/7 webbuild-hashes identiske; alle 7 faktiske APK-aktiver afstemt |
| APK | 4.291.533 bytes, SHA-256 792d04281d4a9860efab65f4dc8a7abb19d591c901b5b054e88d21b8bdb8692e |
| Android native | 2/2 eksempeltests (addition), ikke egentlig enheds- eller platformstest |
| Lint | 18 advarsler; 6 baselinefiltrerede fejl, uændret antal og advarsels-ID-fordeling |
| Preview | Eksisterende automatisk READY [deployment](https://vercel.com/tcp-maker/dk-manager25/6oHo5X1bG6mAVdJbDR6rKJ3WEqvx) dpl_6oHo5X1bG6mAVdJbDR6rKJ3WEqvx, samme revision, ikke public promotion |
| Preview aktiver | 6/6 eksakte bytes via autoriseret hentning; HTML eksakt original bytes + 163 bytes Vercel feedback-script |
| Praktisk browser | Ikke udført: lokal Chromium-eksekverbar mangler, cloudbrowser møder Vercels login. Ikke produktfejl, ikke PASS. |

Artefakt-ID'er: 17989885345 (Android rådata), 17989423385 (Android reports), 17989338766 (APK), 17989298459 (web). Eksakte hashværdier i audit-results.json.

## 3. Analyse og vurdering
Sikkerhedsafhjælpningen har opfyldt den afgrænsede installerede audit og de tekniske regressionskriterier. Ingen fund i dette værktøj er ikke en absolut garanti for sikkerhed. AP2's særskilt godkendte langsigtede karriereresultater bevares, da de respektive kilder er uændrede. A10's materielle forbehold består: betydelig likviditetsakkumulation, ingen naturlige lån/konkurser og intet realiseret akademisalg. Ingen økonomikalibrering på dette trin.

Tre af syv kompilerede aktiver er uændrede mod STOP B (CSS, ikon, manifest); fire har ændret hash (hoved-JS, web-JS, HTML, service worker). Den samlede test-, kilde- og artefaktafstemning består, men tidligere praktisk webtest kan ikke alene bevise det nye builds funktion. Previewets bytes er verificeret uden ny deployment. Derfor foreslås kun én kort afgrænset praktisk kontrol på separat, frisk testprofil: opstart, oprettelse af testkarriere, luk/genåbn eller reload med bevaret tilstand, og evt. JSON-eksport. Ingen gentagelse af de 60 karrierer eller fuld CI uden konkret afvigelse.

Fysiske iOS-/Android-tests af denne kandidat er ikke foretaget. Automatisk gendannelse efter geninstallation/cloud-restore er ikke implementeret; manuel backup er historisk verificeret. Ingen sikkerhedsbeskyttelse slået fra. Ingen public promotion, merge, main-ændring eller AP3-implementering.

## 4. Beslutningsport
Teknisk RV01 PASS. Afhjælpningen indstilles til en afsluttende målrettet praktisk kontrol før STOP C-brugeraccept. Udgivelse af AP1+AP2 er en særskilt beslutning efter evidens og brugeraccept; AP3 forbliver parkeret. 

## 5. Råarkiv
Privat DKManager25_AP0_security_RV01_rawdata.zip, 4.401.071 bytes, 85 filposter; SHA-256 3bb48b1e45dde5d915eff2efa2a03b59992a556c8aaa4194715774aa903dcfc5. ZIP CRC og samtlige manifesthashes verificeret.
