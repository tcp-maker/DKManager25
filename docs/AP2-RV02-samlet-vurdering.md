# DKManager25 – AP2 isoleret: RV02, samlet rådatavalidering, analyse og vurdering
27. december 2026 · AP0's aktuelle AP2-port · Ingen produktændringer, gentests, kumulativ integration eller frigivelse.

## 1. Konklusion og beslutningspunkt

**Teknisk resultat: 11/11 indledende kontroller og 60/60 karrierer bestået.** Alle 60 karrierer blev faktisk gennemført gennem 20 sæsoner, ikke blot korrekt afsluttet ved konkurs. Uafhængig rådataafstemning: 651.753 konkrete kontroludførelser fordelt på 66 kontroltyper, 0 fundne afvigelser. Dette er afledte rådatakontroller, ikke 651.753 nye spiltests.

**Vurdering:** AP2 har dokumenteret en fungerende, reproducerbart konfigureret, isoleret testarkitektur og stærk teknisk konsistens i den afprøvede model. Materiel sportslig/økonomisk balance må ikke sluttes alene fra teknisk PASS. Særligt stor systematisk likviditetsakkumulation og manglende naturlig låne-/konkursforekomst er observationspunkter. Ingen talmæssig balancetærskel blev låst i den oprindelige AP2-plan. AP2.4 skal derfor accepteres som dokumenteret integreret balanceanalyse med disse forbehold, eller en konkret afvigelse skal først afgrænses som en blokering. **Jeg anbefaler ikke en ny stor gentest nu.** STOP A: særskilt brugergodkendelse er stadig nødvendig; ingen AP1+AP2-test endnu.

## 2. Kildegrundlag og evidenskæde
- Låst AP1: `f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d`. AP2-kandidat: [05884da950f5d951aee9d989067a713b40d787b6](https://github.com/tcp-maker/DKManager25/commit/05884da950f5d951aee9d989067a713b40d787b6), branch `work/ap0-ap1-ap2`. Sammenligning: én commit, otte tilføjede QA/CI/dok-filer, nul produktfiler. AP1 er reference, AP3 er udenfor.
- [AP2's specifikation](https://github.com/tcp-maker/DKManager25/blob/05884da950f5d951aee9d989067a713b40d787b6/docs/AP2-isolated-verification.md) og oprindelig historisk [PR #99](https://github.com/tcp-maker/DKManager25/pull/99), som benyttede kunstigt beskyttede karrierer. AP2-RV01: indledende kontrol, 7/7 kildehashes og 11/11 tests; inkluderet som separat, allerede valideret evidens.
- [CI run 52105726464](https://github.com/tcp-maker/DKManager25/actions/runs/52105726464), afsluttet success; 7/7 jobs success (én preflight + seks klynger). Klyngernes GitHub-job-ID, artifact-ID, checksum og filstørrelser fremgår af `analysis/artifact_checks.csv`.
- Seks originale karriere-ZIP-filer: samlet 22.227.274 bytes komprimeret, 453.601.769 bytes ukomprimeret; 312 entries. Hertil preflight-ZIP med syv entries. SHA-256 og byteantal afstemt mod GitHub-metadata, CRC-test og komplette filnavnesæt, eksakt revision og joblog. De 60 individuelle TAP-logs stemmer linje for linje med respektive direkte hentede joblogudsnit. Alle 60 exitkoder 0. De seks klynger havde 10 særskilte caseidentiteter hver.
- Originale ZIP-bytes, UTF-8-dekodede rå joblogs og GitHub API-metadata lagres under `raw/`. Analysedatasæt og Python-programmer ligger særskilt. `audit.py` reproducerer uafhængig kontrol, `analyse.py` de deskriptive målinger. De korrekte testnavne, 60 caseidentiteter, 1.200 sæsonrækker, regnskabskategorier, akademispillerløn og likviditet er direkte afledt af råfilerne.
- Karrierematricen: 4 divisioner × 3 managerstrategier × 5 seeds = 60. Samme klub/seed i alle tre strategier i hvert par. Faste seedværdier 101, 202, 303, 404, 505 er dokumenterede testdesignvalg, ikke godkendte produkttærskler. Startkapital 9,5/10,5/12/15 mio. kr. og tom trup efter den faktiske spilregel; ingen indsprøjtet kapital i karriererne.

## 3. Uafhængig validering

| Kontrol | Resultat |
|---|---:|
| Testklynger/karriereidentiteter | 6/6 / 60/60 |
| Naturlig karriereafslutning efter 20 sæsoner | 60/60 |
| Ugeforløb, afregninger og managerligakampe | 26.400/26.400 |
| Sæsonarkiver og rekonstruerede ligatabeller | 1.200/1.200 |
| Gemte ligakamprecords (inkl. øvrige hold i managerens liga) | 158.400 |
| Gemte pokalkamprecords | 56.400 |
| Regnskabsposteringer | 169.265 |
| Ugeafstemning, fuldt arkivregnskab og start/slutlikviditet | Ingen fundne differencer |
| Faktiske managerligakickoffs med 11 spillere | 26.400/26.400 |
| Genopbygning af sæsontabellernes tal, 132 kampe/12 hold pr. sæson | Ingen fundne differencer |
| Unikke klubber pr. sluttilstand | 48/48 i alle 60 |
| Udfald i rålogen kontra gemt kamp-/karrierehistorik | Ingen fundne differencer |
| Testregistreringer med fail, skipped, cancelled, todo | 0 |
| Afledte check-evalueringer | 651.753, 0 afvigelser |

Råugen anbringer køb/salg, akademisign, eventuelt lån, kamp, afregning og efterfølgende tilstand i en kontrollerbar kæde. 3.923 køb, 65 salg, 3.759 egne pensioneringer og 18.339 rapporterede markedserstatninger. Alle aktive ligakickoffs havde 11 spillere. Efter afsluttet 20. sæson var 35 sluttrupper under 11 pga. terminal pensionering; interessant sluttilstand, men ikke fejl i en aktiv karriere – der er ingen 21. sæson.

Begrænsning: Selve testen kontrollerede genindlæsning, dubletafregning og det komplette spillerpool-ID gennem runtime. Uafhængig rådatakontrol kan afstemme de loggede snapshots, markedsantal, egne spilleridentiteter og sluttilstand, men har ikke snapshots af alle markedsidentiteter i hver uge eller de andre ligaers fulde individuelle kampforløb. Reproducerbar konfiguration er dokumenteret, ikke byteidentisk uafhængig gentagelse af alle 60. Ingen ny fysisk platformtest.

## 4. Sportslig og økonomisk analyse

Tre strategier giver forskellige udfald på de samme 20 klub/seed-par.

| Måling | Forsigtig | Balanceret | Aggressiv |
|---|---:|---:|---:|
| Gennemført | 20/20 | 20/20 | 20/20 |
| Median kontantbeholdning efter 20 sæsoner | 100,69 mio. | 70,81 mio. | 52,10 mio. |
| Sejrsprocent, gennemsnit | 37,33 % | 39,93 % | 44,49 % |
| Point pr. sæson, gennemsnit | 29,53 | 31,21 | 34,19 |
| Gennemsnitlig styrke (testens mål) | 51,06 | 58,67 | 68,33 |
| Klub i Superliga ved karriereslut | 0 | 5 | 15 |
| Ligatitler i Superliga, summeret | 0 | 3 | 41 |
| Pokaltitler, summeret | 5 | 11 | 28 |
| Faktiske oprykninger / nedrykninger før karriereslut | 49 / 71 | 69 / 67 | 54 / 32 |

Forsigtig har højeste slutlikviditet i alle 20 par, aggressiv højeste gennemsnitlige sæsonpoint og styrke i alle 20 og højeste sejrsprocent i 19/20. Ingen strategi er på dette grundlag entydigt dominerende på både økonomi og sport. Korrelationer på karrieredata er deskriptive, ikke kausale: gennemsnitlig styrke–sejrsandel r≈0,80; slutstyrke–trupværdi r≈0,75; sluttrupværdi–løn r≈0,98.

### Økonomisk akkumulation og risiko
- Samtlige 60 øgede kontantbeholdningen: min. gevinst 24,98 mio., median gevinst 59,28 mio., max 101,42 mio. kr. Slutbeholdning 34,48–111,92 mio., median 70,81 mio.
- Median slutkontanter/startkapital 6,21×. 1.122/1.200 sæsoner (93,5 %) med positiv kontantændring, 78 negative. 3 karrierer havde negativ likviditet i i alt ni uger ved afregningens slutning; alle aggressive. Laveste registrerede likviditet −298.500 kr., egenkapitalen efter afregning aldrig under ca. 8,02 mio. kr.
- Nul naturlige låneoptagelser og nul konkurser i de 60. Preflight testede faktisk lån, kreditloft, rentetilskrivning/afdrag og kontrolleret konkurs/genindlæsning; det er en anden evidenstype. Den naturlige matrice beviser ikke, at lånestrategier eller konkursforekomst er realistisk.
- Testpolitikkerne investerer ikke i stadion eller faciliteter, og deres managerbeslutninger søger ikke kontinuerligt at anvende opsparet kapital. Samtlige strategiresultater beror derfor på det valgte beslutningsrum: den store opsparing kan skyldes kombinationen af økonomiske regler og testpolitikker. Ingen påstand om præcist påvist rodårsag eller uendelig akkumulering uden yderligere evidens. **Materiel balanceobservation, ikke logisk regnskabsfejl.**

### Akademi, trup og transfer
Samlet 1.520 producerede talenter, 507 signeret (33,4 %), 1.013 ikke signeret. Der er afstemt 525,655 mio. kr. akademidrift og 1.379,095 mio. kr. spillerløn for akademi-ID'er (lønnen er del af det allerede registrerede samlede lønforbrug, ikke et yderligere udlæg). Brutto værdi ved produktion 982,990 mio. kr.; tilbageværende akademitrupværdi ved karriereslut 434,343 mio. kr. Ingen realiserede akademispillersalg. Omkostninger, produceret værdi, spillerbidrag og slutværdi er forskellige størrelser. Ingen konklusion om kausalt akademiafkast, fordi en matchet kontrafaktisk kontrol uden akademi mangler; det er ikke nødvendigt at køre en sådan stor test, før der er et konkret behov.

| Akademimål (20 karrierer hver) | Forsigtig | Balanceret | Aggressiv |
|---|---:|---:|---:|
| Produceret / signeret | 380 / 167 | 380 / 184 | 760 / 156 |
| Drift, mio. kr. | 88,0 | 132,0 | 305,7 |
| Akademispillerløn, mio. kr. | 421,9 | 474,8 | 482,4 |
| Beholdt trupværdi, mio. kr. | 141,8 | 161,3 | 131,3 |
| Akademisalg, mio. kr. | 0 | 0 | 0 |

Højere akademiniveau producerer flere talenter, men i den konkrete aggressive politik bliver færre signeret end i de øvrige grupper. Det kan skyldes strategi/positionsbehov, ikke i sig selv en akademifejl. Det er en konkret analytisk observation om sammenhængen mellem akademi, ressourcer og trupforvaltning.

## 5. Kravsporbar AP2-vurdering
| Delpakke | Vurdering | Forbehold |
|---|---|---|
| AP2.1 Ø5 | Teknisk bestået | Faktisk kredit/konkurs-afregning i målrettede kontroller; tre midlertidigt likviditetspressede naturlige karrierer, ingen lån/konkurser. Ikke bred empirisk konkursfrekvens. |
| AP2.2 L9 | Bestået | 1.200 sæsoner, tabeller, arkiv, oprykning/nedrykning og næste kamp, ingen rådatadifferencer. |
| AP2.3 L11 | Bestået | 60 × 20 sæsoner, 26.400 afregninger, alle aktive kickoffs lovlige; genindlæsning i testforløbet. |
| AP2.4 A10 | Teknisk bestået; materiel balancevurdering med forbehold | Bevist integreret sammenhæng og strategisk tradeoff; stærk akkumulation, ingen naturlige lån/konkurser, intet realiseret akademisalg. Ingen numerisk norm til at fastslå økonomisk kalibrering. |
| AP2.5 U14 | Bestået | CI 7/7 jobs, 60 separate logs/exitcodes, revision og artifacts afstemt. |

Rålogs fra eksisterende AP1 og AP2-preflight: 8 npm-auditsårbarheder (4 moderate, 2 high, 2 critical), Node-engine-advarsel for Capacitor CLI, build- og Actions-advarsler. Ingen afhængighedsændring i AP2. Disse forhold er separate, dokumenterede restforbehold til før kumulativ udgivelsesbeslutning. Loggen alene viser ikke konkret udnyttelighed eller løsning.

**Anbefaling:** Bekræft den tekniske AP2-verifikation og rådatavalidering (PASS), og foretag særskilt brugerbeslutning om den materielle A10-afgrænsning. Den identificerede opsparings- og risikobalance skal fastholdes som konkret observation og kriterie før fremtidig økonomisk optimering; den må ikke bortforklares eller fejlagtigt erklæres kalibreret. Kun hvis AP2's afgrænsning kræver en konkret yderligere materiel kontrol, skal den formuleres målrettet ud fra fundene og ikke udløse en gentagelse af de 60 gennemførte simulationer. STOP A. AP1 uændret, AP3 ikke inddraget, ingen merge/deployment.
