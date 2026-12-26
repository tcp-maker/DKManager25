# AP3 – RV12: uafhængig rådatavalidering af gentest 10.5

**26. december 2026 – RV12: BESTÅET (afgrænset diagnostik).** Ingen ændring af produktionskode, ingen AP3-accept, ingen ny CI-kørsel.

## 1. Kilde og metode

- [Gentest 10.5 – Actions run 52014089360](https://github.com/tcp-maker/DKManager25/actions/runs/52014089360), låst SHA `d412ec8599cdf653e234d45041f3da8e090e346c`; teknisk 19/19 jobs bestået.
- Originale 19 ZIP-arkiver, samtlige SHA-256 afstemt mod Github Actions-artifactmetadata; ID, run, commit og hash registreret i [AP3-RV12-artifacts.json](AP3-RV12-artifacts.json).
- Hver af de otte manglende kombinationer har en kontrolarm (league-only) og forsøgsarm (league-cup), med samme diagnostiske seed som RV11, fælles referencekapacitet 500 og marginalafgift 120. Kandidaten er diagnostisk, ikke fastlagt produktionsparameter.
- Python-standardbiblioteket og RV11's selvstændige regnskabsfunktioner genberegner beskrevne nøgletal fra originale logposter, uden at importere gentestens JS-evaluator eller parsammenlægger. Låst materialemanifest: SHA-256 `11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d`.
- Kontrol af identiteter, profiler, kildehashes, regnskab, likviditet, liga-/pokaldata, kontrakt-/personalevalg, stadiontrin, vinduer, parvise differencer og referencetest. Faktisk genberegning fra log er ikke en ny simulering eller en ny praktisk browsertest.

## 2. RV-tests og omfang

| Hovedgren | Omfang | Resultat |
|---|---:|---|
| Proveniens | 19/19 ZIP | Bestået |
| Karrierer og fuld horisont | 16 × 20 sæsoner | Bestået |
| Årsregnskaber | 320 | Afstemt |
| Liga-ugeposter | 7.040 | Afstemt |
| Pokalomfang-ugeposter | 7.040 | Afstemt |
| Kontraktpar / personalevalg | 320 / 320 | Kontrolleret |
| Stadiontrin | 226 | Kontrolleret |
| Matchede kontrol-/forsøgspar | 8/8 | Afstemt |
| B1 (bindende, forsigtig/balanceret) | 32/32 | Bestået |
| B2 (bindende, forsigtig/balanceret) | 32/32 | Bestået |
| B3 (alle profiler) | 16/16 | Bestået |
| B5 selvstændig genberegning | 120/120 | Bestået (60 unikke × 2 scopes) |
| Aggressiv B1 / B2 | 32 / 32 | Observationer, ikke bindende |
| B5 ved 25 % efterspørgsel | 40 | Observationer, ikke bindende |
| Forsøgsarme med faktisk positiv pokalafgift | 8/8 | Eksponeret |

B1+B2+B3 = **80/80 bindende kontrolpunkter** på tværs af armene; heraf 40/40 i forsøgsarmen. Forsøgskarrierer 8/8 og kontrolkarrierer 8/8 består deres respektive materielle diagnosticeringskrav. Sammen med RV11/gentest 10.4: 12/12 kandidat-kombinationer og 76/76 bindende kandidatkontrolpunkter på samme seed (40 + 36). Det er ikke den formelle uafhængige acceptmatrix på 120 scenarier.

Begge scopes' originale tekniske logopsummeringer: 79/79 kontroller pr. scope (79 unikke tilfælde); 224 forecast-celler, 4 allerede afregnede kontroller, 20 ligaprobeceller og 3 typecheckprofiler pr. scope. Originale karrierer rapporterer 27.282 verificerede committed savepoints og 16 browserregressioner. Disse logresultater er afstemt, men tests, browser/storage og forecast-suiten er **ikke alle selvstændigt genkørt** i RV12.

## 3. Parvis afstemning

Alle beløb i spillets kr. Identiteten er kandidat minus kontrol = minus direkte pokalafgift plus øvrig nettodifference. Øvrig nettodifference omfatter ændrede indtægter/udgifter i udviklingsforløbet; ikke en isoleret kausal estimand.

| Profil / division | Kontrol slutkasse | Kandidat slutkasse | Direkte pokalafgift | Øvrig nettoændring | Samlet kasseændring |
|---|---:|---:|---:|---:|---:|
| cautious D1 | 36.393.100 | 29.266.300 | 7.126.800 | 0 | -7.126.800 |
| cautious D2 | 44.402.400 | 33.840.000 | 10.562.400 | 0 | -10.562.400 |
| balanced D1 | 32.400.100 | 25.174.300 | 8.918.400 | 1.692.600 | -7.225.800 |
| balanced D2 | 13.942.700 | 20.934.600 | 11.384.400 | 18.376.300 | 6.991.900 |
| aggressive D0 | 24.728.800 | 9.588.900 | 9.726.000 | -5.413.900 | -15.139.900 |
| aggressive D1 | 17.236.200 | 7.297.800 | 9.928.800 | -9.600 | -9.938.400 |
| aggressive D2 | 19.454.900 | 6.295.800 | 15.175.200 | 2.016.100 | -13.159.100 |
| aggressive D3 | 31.960.100 | 5.871.900 | 10.756.800 | -15.331.400 | -26.088.200 |

Forsigtig D1/D2 har samme sportslige forløb, ligauger og øvrige årlige kategorier i kontrol og kandidat; forskellen svarer præcist til den direkte afgift. De øvrige seks par har forskellige ligauger, sportsligt forløb og øvrige nettobeløb. Balanceret D2 viser eksempelvis en højere slutkasse trods den direkte afgift; det understreger behovet for at adskille mekanisk afgift fra samspilseffekter.

Alle 16 karrierer ender uden gæld; rådata viser ingen gæld i forløbet, minimum 11 startere og ingen registrerede naturlige dækningshuller. Det er observationer af disse forløb, ikke et nyt aggressivt acceptkrav.

Samlet verificeret: 689 registrerede pokalkampe, 352 hjemmekampe, 172 med positiv afgift, 83.578.800 kr. afgift, 250.620.000 kr. billetindtægt og 53.750.000 kr. præmier, summeret på tværs af begge arme (ikke 689 unikke virkelige kampe).

## 4. Marginaler og forbedringspotentiale

- **Aggressiv D3, forsøgsarm:** S8/U13 før 18.900 kr., nettostrøm −101.700, efter −82.800; næste uge +35.200. Ingen pokalkamp, ingen pokalpostering den pågældende uge. B3-længde 1 uge mod maksimum 44; kontrolarm havde 0 og minimum 471.900 kr. Observeret likviditetsrisiko, ikke en B3-fejl. Der kan ikke tilskrives en direkte pokalafgift i den pågældende uge. Bevar som observationspunkt ved uafhængigt seed.
- **Balanceret D2, S5:** laveste bindende kandidat-B2 i RV12 = 0,29991 mod minimum 0,25 (afstand ca. 0,04991 års driftsudgifter). D1 S5 = 0,31930. Forsigtig D2 S5 = 0,53911. Disse ligger alle inden for manifestets intervaller.
- Aggressiv B1/B2 forbliver observationer og er hverken beståede eller fejlede bindende punkter. B5's 25 %-efterspørgsel tilsvarende.
- 15/16 karrierer uden negative afregningsuger. Den eneste observerede negative uge er ikke identisk med en afvisning af materialekravet.
- Afgrænsning: samme seed; 12/12 diagnosticerede kombinationer er ikke ensbetydende med endelig økonomisk balance. Ingen påstand om sikker robusthed uden uafhængige frø/acceptmatrix.

## 5. Reproducerbarhed og kontrollens følsomhed

Download originalartefakterne fra ovenstående run, giv dem de metadata-angivne korte ZIP-filnavne, og kør:

```sh
python scripts/ap3-rv12-audit.py ZIP_DIR docs/AP3-RV12-artifacts.json scripts/ap3-material-manifest-v1.json RV12-results.json
```
To uafhængige kørsler af auditprogrammet på samme råfiler gav byte-identiske resultater. Resultatets SHA-256: `0607bf0e5f4ecaab26c0d890c639f43cce5c1036b43918cc6159df2c3e80b811`. Fem bevidst ændrede kopier (posteret pokalafgift, ugentlig slutkasse, årlig pokaludgift, uventet postering på kontrolarmen og parvis kassedifference) blev alle korrekt afvist. Originaldata er uændret.

Maskinresultat: [AP3-RV12-results.json](AP3-RV12-results.json).

## 6. Afslutningsport

RV12 afsluttet og bestået. Anbefalet næste handling er konsolidering af RV11 + RV12, vurdering af de diagnostiske marginaler og dernæst beslutning om videre uafhængig afprøvning. Ingen automatiske ændringer af A120, det låste materialemanifest, produktionskode eller main. AP3 skal fortsat bestå isoleret og samlet, før AP0-integrations- og udgivelsesportene behandles.
