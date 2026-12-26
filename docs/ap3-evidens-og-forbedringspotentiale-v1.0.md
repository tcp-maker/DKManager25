# AP3 — evidensstatus og overførsel af forbedringspotentiale, 26. december 2026

**Beslutning: AP3 STOP.** Selvstændig AP3 først, dernæst særskilt godkendelse og AP0's kumulative porte. Ingen ændring på main eller i gameplay. Rapporten fastholder eksisterende H-, A-, R- og P-identiteter; B1–B8 er alene foreslåede rapporteringsgrupper.

## 1. Afsluttede tests — revisionsbundet evidens

- [Økonomiaudit 51883574088](https://github.com/tcp-maker/DKManager25/actions/runs/51883574088), revision `3d89f4099f62dd4b70c35fbcd90be6606c580f62`: 36/36 job PASS, 4 startdivisioner × 3 strategier × 3 seeds, hver 20 sæsoner, 15.840 uger. Alle 36 komplette JSON-resultater/flag gennemgået. Alle scenarier anvendte recoveryMode=reference. Økonomiske flag er diagnostiske, ikke materiel accept.
- [H1-T6 51883574092](https://github.com/tcp-maker/DKManager25/actions/runs/51883574092), samme revision: 36/36 normale scenarier, negativ kontrol og samlet gate PASS (38/38 jobs). Alle 36 normale logs har result, storageRecovery og browser-regression. Faktiske 9.240 simulerede uger; 29.724 observerede in-memory commits, 29.724 uafhængigt verificerede commits og 29.724 vellykkede primærskrivninger; 39.756 synkroniserings-/læsekontroller. 36 primære kvote-retries, 5.256 samlede kvoteafvisninger. Alle aktive slutgemninger læsbare, browser-regression PASS, ingen uafklaret mismatch i scenarierne.
- [Negativ kontrol](https://github.com/tcp-maker/DKManager25/actions/runs/51883574092/job/160408409741): faktisk undertrykt primærskrivning gav forventet H1-T6 INDEPENDENT_STATE_MISMATCH. [Samlet gate](https://github.com/tcp-maker/DKManager25/actions/runs/51883574092/job/160414066449): T6 MATRIX GO, H1 samlet STOP.
- [P-raket 51884187450](https://github.com/tcp-maker/DKManager25/actions/runs/51884187450), revision `b21e41bd4b330ed7142c700579a7bcf536c2258b` på separat gren: P1–P9 9/9 verificeret i rå gate-log; K1–K8 + P10_1..8 bestået ved seneste kontrol, K9 under kørsel; afsluttende selvstændig P10 ikke færdig. Ingen sammenblanding af revisionsgrundlag.

H1-T6 gælder browserens simulerede lager og observerede relevante GameProvider-commits. Det er ikke bevis for iOS/Android native klient, ubegrænset kvote eller alle asynkrone afbrydelsessituationer. Historiske rapporter bevares.

## 2. B1–B8 – økonomisk balance, rå resultater

| Punkt | Observation (36 scenarier, 20 sæsoner) | Fortolkning / næste måling |
|---|---|---|
| B1 Kapitalakkumulering | 25/36 over 100 mio. kr.; median 150.883.700 kr.; spænd -2.729.010 til 208.920.700 kr. | Undersøg kapital relativt til omkostninger, investeringsmuligheder og risikoprofil. 100 mio. er screeningsgrænse, ikke godkendt maksimum. |
| B2 Likviditet | 12/36 med >22 sammenhængende negative uger; 3.229 negative uger, alle aggressive; 56 med negativ egenkapital | Undersøg krisevarighed, genopretning og strategiunderstøttelse. 22 uger er screeningsgrænse. |
| B3 Kredit | 558 negative uger uden registreret lånegæld; 12/36 har optaget lån; alle slutter med nul registreret lånegæld | Skeln overtræk, registreret gæld, rentesats og likviditet. A2.1 kreditvarianter kan undersøges, men ikke implementeres uden beslutning. |
| B4 Løn | Median løn/tilbagevendende indtægt 68,0 % efter sæson 1 → 16,2 % efter sæson 20 | Adskil fan-/indtægtsvækst, lønprofil, trupstørrelse, transfers og alder. Ikke automatisk krav om konstant ratio. |
| B5 Drift | Median driftsmargin 11,0 → 71,3 %; median ugentlig tilbagevendende indtægt 349.125 → 991.750 kr.; udgift 303.200 → 297.700 kr. | Kildeopdel væksten. Medianer kan ikke subtraheres som én klub; mål net pr. scenarie. |
| B6 Transfer | 35/36 har råd til hele det registrerede marked ved sidste checkpoint; 1/36 ingen; median antal gennemsnitligt prissatte trupspillere, som kassen svarer til: 4,5 → 170,5 | Skeln købekraft fra faktisk udbud, indkøbsregel, prisfordeling, alder og positionsbehov. |
| B7 Trup | Seks balanced-scenarier slutter med 7–10 spillere (Superliga/2. division), alle med >136 mio. i kassen og 358 affordable markedsregistreringer | Sluttrup efter pensionering må ikke sidestilles med ikke-spilbar kamptrup. Mål før kamp, efter settlement og næste rekrutteringsvindue. |
| B8 Konkurs | 0/36 konkurs; 56 uger negativ egenkapital i aggressiv strategi | Undersøg forhold mellem negativ egenkapital og den gældende konkursregel; en given konkursandel er ikke et allerede godkendt mål. |

| Strategi | Median slutlikviditet | >100 mio. | Negativ likviditet >22 uger | Sluttrup <11 |
|---|---:|---:|---:|---:|
| cautious | 167.311.000 | 12/12 | 0/12 | 0/12 |
| balanced | 163.907.350 | 12/12 | 0/12 | 6/12 |
| aggressive | 49.505.075 | 1/12 | 12/12 | 0/12 |

Median slutlikviditet pr. checkpoint: sæson 1 3.395.250; 5 14.269.425; 10 35.868.350; 15 85.499.850; 20 150.883.700 kr.

H4/stadion knyttes til B1, B5 og B6. Median teoretisk købekraft i de eksisterende opgraderingsomkostningsenheder er 1 → 60 fra sæson 1 til 20. Det er ikke 60 lovlige eller faktiske stadiontrin. Den godkendte kapacitetsspecifikation og U2-grenen skal verificeres særskilt. Økonomiauditten registrerede desuden primære kvote-retries i 36/36; disse er tekniske lagerhændelser og ikke økonomiske balancefund.

## 3. Overførsel af implicit forbedringspotentiale (brugerens metodiske note)

Enhver afsluttet test kan frembringe både (a) et bestået/fejlet acceptkriterium, (b) en afvigelse eller mulig ubalance og (c) et implicit forbedringspotentiale. (c) videreføres som kildebundet, ikke-godkendt hypotese til næste relevante test; det bliver ikke automatisk til en fejl, et ændret krav eller en produktionsændring. Tidligere testresultater og kravbaselines omskrives ikke. Hvert punkt har observation, kilde, forventet virkning, næste undersøgelse, berørte AP/H/R/P og status.

| ID | Potentiale / kilde | Videreføres til | Status |
|---|---|---|---|
| FP1 | B1/B4/B5: indtægter vokser stærkere end tilbagevendende udgifter | H3/A1: kildeopdeling og matched-seed følsomhed | Hypotese; ingen satser låst |
| FP2 | B2/B3/B8: negativ likviditet, nul registreret gæld og ingen konkurs | H3/A2.1: kreditmodel, krise og genopretning | Hypotese; politik kræver særskilt beslutning |
| FP3 | B6/B7: høj købekraft og lille sluttrup | H2/A3/P1–P10: observeret rekruttering før/efter sæsonskift | Hypotese; P-raket afventes |
| FP4 | H1-T6: aktive gemninger korrekte trods kvote-retries | H1-T4/T5: mindre og store codec-formater, historikstørrelse, målt afvisning og retry; senere faktisk klientplatform | Testudvidelse tilføjet, platform uafklaret |
| FP5 | H4: høj købekraft i stadion-omkostningsenheder | H4/U2: kapacitet, omkostning og rentabilitet på godkendte trin | Hypotese; særskilt U2-verifikation |
| FP6 | Tre historiske snapshots kan overskride simuleret 5 MiB samtidig med backup og primær ved store packed saves (lokal prætest) | H1-T5f: kontroller at eksplicit snapshot-afvisning rapporteres og bevarer aktiv tilstand | Lokal browserstub: PASS; GitHub afventes; ønske om bedre lagerudnyttelse videreføres, ikke automatisk krav om tre ved fuld kvote |

### Resterende H1-kvalifikation
På grenen `test/ap3-h1-final-fixtures` (fork fra `3d89f4099f62dd4b70c35fbcd90be6606c580f62`, samme applikationskode) tilføjes fem selvstændige fixtures: T5e small/packed med under/på/over beregnet kvote og bytejournal, T4f small/packed med tre historikpladser, afbrudt skrivning og retry, T5f pakke-/historiktryk med eksplicit snapshot-afvisning. Lokalt simuleret browser med originale storage-/codec-kildefunktioner og native stub: 19/19 PASS; kontrol med tvungen fejl: 19 PASS/1 forventet FAIL og nonzero exit. GitHub med projektets faktiske afhængigheder skal verificere begge. Ingen produktsatser eller applikationsfiler ændres. Første fixture-prototype med for stor historik viste faktisk kvoteafvisning; rotationstest benytter derfor en målt pakke der kan rumme tre snapshots, mens den separate T5f fastholder og tester den større kvotebelastning.

Næste beslutning: kontroller den nye H1-suite og afgræns native/praktiske platformkrav; H1 GO kræver samlet kravdækning og dokumenteret evidens. H2–H4 har egne krav, ikke alle dækket her. P10 slutport og konsolidering på én AP3-revision afventes. AP3 STOP, main uændret.
