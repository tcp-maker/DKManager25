# AP3 – konsolideret kandidat og STOP/GO-grundlag (29.12.2026)

**Status: produktkoden samlet og synkroniseret på særskilt isoleret GitHub-udviklingsgren; individuel præflight og tidligere integrerede sammenligninger dokumenteret. Ingen samlet AP3-accept.**

## 1. Kildeafstemning

- Frigivet AP1+AP2 (afgrænset release) `abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a`, låst gren kontrolleret identical. Main `419ddb32db46289b39b23fab0196949369ed6c9e` kontrolleret identical.
- Ny produktkandidat: [work/ap3-consolidated-2026-12-29](https://github.com/tcp-maker/DKManager25/tree/work/ap3-consolidated-2026-12-29), [7165c509](https://github.com/tcp-maker/DKManager25/commit/7165c509c688cacdb1c83caf483581fc87736481). Parent den eksisterende isolerede gren 9cb6da22d3b97c0af557f2f16739e37bdb6052b6, som er verificeret uændret. Ingen PR/merge/produktion. Ingen push- eller PR-CI-run observeret ved kontrol.
- Lokal rekonstruktion startede fra 126 tidligere verifikationskontrollerede relevante blobs fra GitHub 0a5bab9412f84fe652a782576c228a8d327b6979. Remote isoleret gren avancerede 4 QA-only commits (16 scriptfiler; ingen src-diff). 15 ændrede eksisterende src-blobs matched eksakt parent, 10 nye bekræftet fraværende. 25/25 nye src-blobs eksakt SHA-1-match mod lokalt testet produktrevision 0133373591b7b23c9f725e4df6221c75c5adadea. GitHub diff eksakt 25 forventede src-filer, 1 commit foran, 0 bagud. Behold gamle testfiler, frosne reference og historiske resultater. Lokal V2.12-testmanager og den diagnostiske produkt-runner (36a871e1755e1ad2890dd914d8ca214398a9a8dc) er ikke portet i denne produktcommit. Derfor ikke påstå identisk komplet testrevision eller fuld CI.
- Samlet kilde inkluderer AP0/AP1's lokale komprimerings- og lagerkorrektion som tidligere testet afhængighed; den får stadig egen kumulativ lagrings-, migrations- og sikkerhedsgate. Ingen ændring af historisk frigivet AP1/AP2.

## 2. Konkrete forbedringer og evidens

| Element | Udviklings-/produktstatus | Kontrol og rest |
|---|---|---|
| U1.1/U1.2 kampberettigelse, AI | 4–11 distinkte ejede spillere, mindst én i hver kæde; 14+ AI, naturlig XI, max trup 22; produktkodens projektion bevaret. | Ny kanonisk AI-grid 385/385 (48×4 sæsoner×2 uger + 48-klub assertion); tidligere 356/356 regression og 184/184 naturlige XI i produktpiloter. Ejerskabs-/transfer-cases i regression; ikke praktisk brugerflade. |
| U1.3/U2.1/U2.2 divisionsindtægt | Media 90/80/70/60k, eksisterende sponsormodel og matchresultateffekt, foreløbige satser. | 84/84 kommercielle kildekontroller. Endelig langsigtet balance/accept udestår. |
| U1.4/U2.3 stadion | Kapacitet 3000/1800/1000/500, variable trin 500–2500, A120/500 og samme liga/pokal forecast. | 128/128 tekniske stadionspecifikke tests, 60/60 materielle B5 (20 kvart efterspørgselsobservationer, reduktioner særskilt). 12 ældre matchede stadionscenarier med komprimering bestod før bank/startvalg; 36 frosne jobs på samlet kandidat udestår. |
| U1.5/U2.4 økonomi og helhed | Bank: almindeligt lån & overtræk ens sats, egenkapital ≤0 konkurs, 10% kassekreditgrundlag, særskilte adgangs-/afdragsregler. V2.12 managerpolitik er QA, ikke produktspiller. | 356/356 seneste lokale regressioner inkl. bank, faktisk ugeafregning og låneparitet; tidligere kontrollerede stress/re-fi. Normativ manager-/classifier-kontrakt ikke godkendt endnu; frossen matrix udestår. |
| R2/R3 – A/B-start og trupbalance | Frivilligt A tom trup eller B 18/17/16/15 med samme start-egenkapital, C2-marked, 25% kasse ved B, GY D1 fornyelse. | 48/48 åbningsmatch, 96 JSON-reloads, 8/8 produktreplays, 176/176 identiske uger. Repræsentative 1/5/20-årige tidligere diagnoser, ikke nuværende fuld 20-årsmatrix. B driftsudfordring og faktisk UI-test udestår. |
| R1/KP5/AP0 – lagring | Tabsfri ny codec, kvotepruning, op til 3 historikversioner, kompatibel ældre import. | Tidligere 12/12 stadionlagrings-RV, 20.000 commits, 88,96% samlet målt UTF-16-besparelse, browser/eksport-import på ældre kandidat. Ny 356/356 regression og 8/8 primær-memory audit i mock; fysisk iPhone/Android og rollback til frigivet AP1+AP2 på endelig kandidat ikke afsluttet. |
| KP6/P8/P10 kvalitet og teststruktur | Eksisterende rå-/uafhængig audit, klassifikatorer, 120 låste jobs. | Lokal A/B-runner nægter med vilje frosne job-ID'er; GitHub historisk V2.4-runner/classifier bevaret; skal porteres særskilt i testkontrakt med V2.12 og korrekt konkursgrænse, ikke ændre økonomiske B1/B2/B3/B5-grænser. P1–P10 individuelt+samlet, H1–H6, K-kryds og samlet RV/STOP A udestår. |

**Ny præflight på lokalt identisk produktkode:** 597/597 tekniske enkeltkontroller (84+385+128), 60/60 B5 materielle. 356/356 regressioner og 8/8 matchede étårige produktreproduceringer er tidligere afgrænset RV, ikke fuld CI på GitHub-commit.

## 3. Kort A/B-bæredygtighedsvurdering: tidligere rådata

Genberegning fra 24 historiske 20-årige C2-scenarier (12 A, 12 B; 10.560 uger, én seed, 3 strategier, tidligere ens 16-mandstrup i B). SHA-256 mod tidligere manifest kontrolleret. Anvend de låste økonomiske B1/B2/B3-formler uændret, ikke ny testkørsel. Kun historisk materiel diagnose (ikke øvrige frosne krav eller nuværende produktaccept). D2 B er uændret trup; D0/D1/D3 B revideret, og historiske resultater kan ikke anses som nuværende 20-årsevidens.

| Historisk C2 | A | B |
|---|---:|---:|
| Materiel B1/B2/B3 profiler | 11/12 | 10/12 |
| B1 femårsvinduer | 32/32 | 30/32 |
| B2 reservevinduer | 31/32 | 32/32 |
| B3 likviditet | 12/12 | 12/12 |
| Konkurser | 0 | 0 |
| Negative kasseuger | 0 | 11 |

Tre konkrete gamle afvigelser: A SL cautious B2 S20 3,131724 mod maks 3 (overskydende kasse, 4,39 % over grænse), B SL cautious B1 S5 -0,010638 mod min 0 (driftsbalance), B D1 balanced B1 S15 0,106468 mod maks 0,10 (for stor positiv vægtet økonomibalance). B1 er (I-E)/(I+E) over fem år, ikke almindelig nettoindtægtsmargin. Alle B3 består. De 8 nye matchede produktforløb reproducerede 1-årsdriftsunderskud i B mod A, men ingen konkurs eller negativ kasse. D0/D1 revideret B aggressive femårspilot uden negative uger, D2 gammel 20-år provet med samme allokering; D3 revideret B kun étårigt. B kan være sværere/rente- og lønfølsom; ikke automatisk ændre satser eller forveksle teknisk PASS med balance. Der er ikke statistisk bevis for divisionernes relative sværhedsgrad.

## 4. Forslag til næste port – testkontrakt og målrettet afklaring (brugerbeslutning)

1. Bevar låste 120 jobs (36 økonomi + 36 stadion + 36 H5 + 12 P10; max 1.932 sæsoner) som hidtidigt bindende grundlag, A default. Ingen ommærkning af delresultater til frossen accept. V2.12 som anbefalet normativ **forsøgsmanager** – godkend dette særskilt, en realistisk beslutningspolitik er ikke funktion i selve spillet. Bevar B1/B2/B3/B5, P/H og K-krav; kun ændre konkursvalidering til brugerens allerede besluttede nettoegenkapital ≤0 og korrekt 10%-kredit/rente-kontrakt. Sondre mellem faktisk konkurs, ubalancer og softwarefejl. Frys runner/classifier + startmode-identitet, råaudit og revisionshash før kørsel; GitHub-kandidatens gamle testkontrakt er endnu ikke portet.
2. Før en stor matrix foreslås kun fire beslutningsrelevante par/forløb på det reviderede produkt: A SL cautious 20 år (bekræft B2), B SL cautious 5 år (B1), B D1 balanced gennem checkpoint S15 (B1), B D3 balanced 5 år (lavere divisions bæredygtighed, tidligere kun 1 år). Genbrug verificerede matchede A-kontroller når egnet som diagnostik. Resultater kan medføre korrekt, målrettet intervention – eller vise, at en tidligere afvigelse ikke er aktuel.
3. Udarbejd et særskilt mode-B-tillæg til P1–P10/H-krav med passende dækning af 4 divisioner og 3 strategier. Anbefalet ikke blind dobbeltkørsel af hele 120-job matrix; alle fælles mekanismer og kildeidentiske beviser genbruges kun med eksplicit gyldighed. Fastlæg B's materielle økonomi- og P10-horisont og stikprøvedækning før endelig godkendelse; ikke uautoriseret reduktion af de eksisterende 120.
4. STOP A efter 100% individuelt/samlet P1–P10 og øvrige obligatoriske kontroller, rådatavalidering og brugerens samlede accept. Derefter særskilt AP0:3 integration (AP1+AP2+AP3), STOP B/C, migration og konkret fysisk test. Særskilt frigivelsesgodkendelse; main/produktion først derefter. Ingen AP4+ her.

## 5. Råreferencer

Ny kilde-/grenverifikation og 3 individuelle kontrolresultater i arkivets JSON og SHA256-manifest. C2 20-års råarkiver: libfile_d6c042312bb08191baca5da47211d746, libfile_d4d9994801448191801f7afef86f2034, libfile_74e4ca6c9834819193e07b75a44fb618. Reviderede 5-år: libfile_3af928f8cf3481919c3377f13e53dded og libfile_8782f47ab24481918bfc810bdf71614d. Startvalg-kvalitetssikring libfile_5180795bfeb881918ecd74d2512a1935, produktpatch libfile_0657214f92dc819191102e2ef257f50b. Bank V2.12 libfile_cf3d86fd35988191be9b5b806efec49c, låneharmonisering libfile_eb641cc499f48191ae7746ac6dd8d16d. AP0 lagring libfile_dff9093d130c8191a94f2e27070dd3ed; 12 stadion libfile_ef3db2bd27348191bad82983da9a73c1. Tidligere rådata genbruges, ikke duplikeres.

[Nyt kompakt råarkiv og manifest](https://chatgpt.com/library?file_id=libfile_8040d141996481919c117c8fd6b3f6c7&account_id=personal); 32.468 bytes, SHA256 `cedc83d09cbf05487f33218a22250299fa7e2c37c9a3fa7d324ad5fdd900cf14`.
