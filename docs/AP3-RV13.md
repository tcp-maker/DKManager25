# AP3 – RV13: uafhængig rådatavalidering af kandidataccept
27. december 2026. **Kilderevision valideret med én udtrykkelig terminal evidensbegrænsning; produktkandidat ikke bestået.** Ingen produktændringer, ny simulation, ny acceptgrænse eller main-integration.

## 1. Kildehierarki og auditmetode

- [Overordnet AP0/arbejdspakke- og godkendelsesstyring](https://github.com/tcp-maker/DKManager25/issues/106); de kumulative AP1 → AP1+AP2 → AP1+AP2+AP3-porte fastholdes.
- [RV11/RV12-konsolidering](AP3-RV11-RV12-konsolidering.md), [låst kandidatplan](AP3-kandidat-acceptplan.md), [regressionseftersyn](AP3-kandidat-regressionseftersyn.md).
- [Låst manifest](../scripts/ap3-material-manifest-v1.json), SHA-256 `11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d`; [maskinplan](../scripts/ap3-candidate-test-plan.json); 120 planlagte scenarier.
- [Run 52067552696](https://github.com/tcp-maker/DKManager25/actions/runs/52067552696), fast revision [6e598396](https://github.com/tcp-maker/DKManager25/commit/6e59839670b2d73449db46170565b8b77baa4797), [præflightlog](https://github.com/tcp-maker/DKManager25/actions/runs/52067552696/job/160994676781). Jobregister og arkivregister fra GitHub REST; 73/73 ZIP-størrelser, SHA-256, CRC, unikke navne og revision afstemt; 72/72 scenarie-ID'er mod uafhængigt genereret frosset grid. 5 indledende jobs PASS; 311/311 regressioner, 23/23 classifier-tests, separat syntetisk P10-kontrol, individuelle kilder m.m. bestået ifølge præflight.
- [Produktets økonomiregler](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/src/lib/economy.ts), [bogføring](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/src/context/GameContext.tsx), [testmanager og loginstrumentering](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts), [oprindelig accepteringsproces](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/ap3-candidate-accept.mjs), [classifier](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/ap3-candidate-material-metrics.mjs). Beregninger udført i Python-standardbibliotek, uden import/afvikling af den oprindelige JS-classifier. Sammenhold med classifier-rapport **efter** genberegning.
- Auditreproducerbarhed: [program](../scripts/ap3-rv13-audit.py), [negative kontroller](../scripts/ap3-rv13-audit-test.py), [arkivregister](AP3-RV13-artifacts.json), [jobregister](AP3-RV13-jobs.json), [maskinresultat](AP3-RV13-results.json). To hele auditkørsler byte-identiske, positiv rådatakopi accepteret og 8 manipulerede kopier afvist (årsregnskab, liga, pokal, seed, likviditet, classifier-resultat, vindue, lagring). Råarkiver består uændret på GitHub Actions; de er ikke kopieret ind i kildegrenen.

## 2. Resultater og dækningsgrad

| Spor | Bestået | Classifier FAIL | Blokeret uden classifier | Ikke afviklet |
|---|---:|---:|---:|---:|
| Økonomi | 9 | 26 | 1 | 0 |
| Stadion | 7 | 29 | 0 | 0 |
| H5 | 0 | 0 | 0 | 36 |
| P10 | 0 | 0 | 0 | 12 |
| Samlet | 16 | 55 | 1 | 48 |

72/72 jobkonklusioner er afstemt. 71/71 eksisterende classifier-rapporter stemmer med uafhængig genberegning af alle rapporterede bindende B1/B2/B3-vinduer. 16/72 = 22,2 % godkendt, 56/72 ikke-godkendt; ikke 72 positive karrierer. 59 fulde 20-sæsoners forløb, 12 konkurser (88–136 afregnede uger), én trupblokering efter 352 uger. 1.256 årsregnskaber (1.250 fulde, seks delvise) og 27.554 liga- samt 27.554 pokal-ugeposter afstemt, inklusive 2.429 pokalkampe (1.235 hjemme, 1.088 med positiv afgift). Faktisk kontroldata: 106.987 rapporterede verificerede commit-savepoints, 72 browserregressionsmarkører, ikke en ny uafhængig storage-replay.

A120/500: alle 27.554 liga- og 27.554 pokalposter stemmer med selvstændig omkostningsberegning fra logget kamp- og økonomikontekst, hjemme/ude, kamp- og årsnøgler, relevante årsledger-poster (liga/pokalbilletter, præmier, medieindtægt, liga/pokaldrift), ugentlig netto-bro og afsluttet sæsonkasse. De 60 krævede B5-celler og 20 observationsceller genberegnet med de frosne krav; 60/60 PASS. B5 er statisk marginal stadionbalance, **ikke** den dynamiske karriereaccept. Ingen evidens for ny fejl i den kontrollerede A120/500-afgiftsbogføring. Dette er ikke bevis for at satsen er optimal.

### B1–B3: observationer på bindende målinger
| Kriterium | PASS | FAIL | Ufuldstændig | Ikke bindende/ikke relevant |
|---|---:|---:|---:|---:|
| B1 (5-årsvinduer) | 233 | 6 | 1 | 48 |
| B2 (5-årskontrolpunkter) | 177 | 62 | 1 | 48 |
| B2 karrierehorisont | 59 | 1 | 0 | 12 |
| B3 (fortløbende negative afregningsuger) | 56 | 16 | 0 | 0 |

B2: 53 under nedre grænse 0,25 og 9 over øvre grænse 3; 34 under 0,25 allerede ved sæson 5. Alle seks B1-afvigelser under nedre strategi-grænse. B3: 12 aggressive konkurser (87–134 fortløbende negative uger) og fire øvrige B3-fejl: forsigtig D3 seed C (36 uger) samt de balancerede D0 seed B-scenarier med legacy, hold og expand (55 uger hver); se maskinresultat. B3's grænse fastholdes på 22 respektive 44 uger.

### Afvigelser uden dobbelttælling
| Kombination | Antal afviste scenarier |
|---|---:|
| Kun for lav B2 | 33 |
| Kun for høj B2 | 5 |
| B1 + for lav B2 | 1 |
| B3 + B1 + for lav B2 | 4 |
| Konkurs + B3 | 12 |
| Trupblokering + B2 karriere, B1, lav B2, manglende S20 | 1 |
| I alt | 56 |

44 scenarier har B2-afvigelse (inkl. det blokerede); 38 alene B2. Ingen fejlslagne scenarier kun B1. Grupperne er klassifikation af målte afvigelser, **ikke 56 rodårsager**.

### Profiler, divisioner og overlap
| Profil | Bestået | Ikke bestået |
|---|---:|---:|
| Forsigtig | 4/12 | 8/12 |
| Balanceret | 12/48 | 36/48 |
| Aggressiv | 0/12 | 12/12 |

| Division | Bestået | Ikke bestået |
|---|---:|---:|
| D0 | 0/18 | 18/18 |
| D1 | 1/18 | 17/18 |
| D2 | 9/18 | 9/18 |
| D3 | 6/18 | 12/18 |

72 scenarie-ID'er repræsenterer 51 forskellige **registrerede liga-/pokal-ugepostsekvenser**, ikke et statistisk uafhængigt sample: alle 12 balancerede legacy/hold-par har identiske ugepostsekvenser, samt ni expand/adapt-par i D1–D3. Blandt de 51 registrerede sekvenser: ti PASS, 40 FAIL, én blokeret. De låste 72 scenarie-ID'er forbliver acceptgrundlaget; intet fjernes af den grund. Fingerprint og par findes i maskinresultatet.

## 3. Særtilfælde: FC Helsingør, forsigtig D3, seed A

[Job 160995039135](https://github.com/tcp-maker/DKManager25/actions/runs/52067552696/job/160995039135): efter 16 fulde sæsoner (352 afregnede uger) stopper sæson 17 uge 1 uden spillere eller råd til en eneste spiller. Sidste afsluttede årsledger har kasse −661.487, nul gæld. Terminal kasse −242.231, gæld +419.256, samlet loanTotal øget med 419.256 ift. afsluttede årsregnskaber. Rådataens blokering, låne-/gælds- og kassesummer gør broen konsistent, men der foreligger ingen detaljeret særskilt terminal transaktionsledger, fordi næste uge ikke afregnes. Koden håndterer nødlån også for forsigtige profiler, jf. economy-stress.ts linje 598–604; det er ikke dokumenteret som en ny produktfejl. Gate på linje 41 stopper på kasseforskel og result.json mangler: ikke et beregnet classifier FAIL. Det er **stadig et afvist/blokeret scenarie**; kriterier er ikke lempet. Uafhængige B1/B2-målinger for S5/S10/S15 er kontrolleret, B3 PASS (13), S20 INCOMPLETE. Anbefalet senere separat terminal instrumentering ved næste godkendte test, ikke sletning af afvigelsen.

## 4. Metodisk vurdering og næste arbejdstrin

RV11/RV12: 12/12 diagnostiske kandidatforløb, 76/76 bindende kontroller ved ét diagnostisk seed og forsøgsprofilerne Z4S3/Z4/Y3. RV13: anden **låst** reference-manager (position/recovery reference), tre reserverede seeds og flere stadionpolitikker. Kilde: economy-stress.ts linje 36–41; forsigtig 11 spillere/coach 0/akademi 0, balanceret 13/2/2, aggressiv 18/5/5, sæsonstartlån i aggressiv profil (linje 505), nødlån ved blokering (598–604). RV11/RV12 og RV13 er ikke ensartede forsøg: de første prøver af en mekanisme med justerede profiler var grønne, det låste acceptprogram er rødt. Fælles kildeberegninger og bogføring er afstemt; det beviser ikke, at forskellene skyldes managerprofil alene eller en bestemt produktsats.

**Næste: afgrænset rodårsagsanalyse (ikke endnu en bred test).** Undersøg B2-reserveunderskud tidligt (S5), overskud sent, aggressiv kapital-/omkostnings/loan policy, samt den isolerede R2-blokering/terminal evidens. Sammenhold investeringer, løn, indtægter, transfer-/trupfornyelse, gæld og likviditet med tidsserier og matched profiler/seed; adskil testdesign, managerpolitik, produktforhold og dokumentationsmangler. Prioritér scenarier med højt informationsudbytte og undgå duplikerede forløb i diagnose, men bevar bindende slutacceptkrav. Ingen automatisk gentest, ændring af satser, managerprofil eller main.

### Begrænsninger
Rådataaudit efterprøver de loggede oplysninger, ikke en fuld uafhængig replay af den underliggende spil- eller lagringsmotor. B3's negative afregningsuger, kasse, låne-/drifts-/billetposteringer og B1/B2 genberegnes; uloggede mellemhandlinger, native enheder og H5/P10 er ikke verificeret af RV13. Rådata om blokering har den udtrykkelige terminale ledgergrænse. De 72 jobs, der blev kørt, er ikke hele AP3 og heller ikke de 120 planlagte; H5/P10 blev blokeret af den ikke-beståede port. Ingen AP3-godkendelse og ingen AP0-udgivelse.
