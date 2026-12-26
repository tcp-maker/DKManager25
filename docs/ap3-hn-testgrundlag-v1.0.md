# AP3 — H(n) testgrundlag og klargøring v1.0
Status: TESTKLARGJORT, ikke testkørt. Branch: `test/ap3-final-remediation-qa`.
Reference: 3-trinsraket GitHub Actions run 51840747076, 36/36 scenarier bestået, tre GO.
Denne reference er en baseline, **ikke** dokumentation for at H1–H6 er bestået.

## Ufravigelige regler
1. Godkendt testgrundlag T(n) og konkrete resultater bevares uændret; ændringer kræver ny version, begrundelse og relevant gentest.
2. R1–R4 bevares som oprindelige problemidentiteter; R5, R6, ... oprettes ved nye fund. Status, årsag og rettelse ajourføres separat.
3. H1–H4 har T1 funktion, T2 samspil/belastning, T3 langtid/grænser. Alle teknisk mulige deltests gennemføres og rapporteres, også efter fejl. Kun den efterfølgende STOP/GO-gate blokerer næste hovedtest.
4. STOP ved fejl, ufuldstændig test, uopfyldt krav eller manglende evidens. GO kræver samtlige obligatoriske kriterier bestået.
5. H5 overvåger H1–H4 løbende og gennemfører derefter en særskilt integreret kontrol; H6 kontrollerer P1–P10 individuelt og samlet, inklusive P10.
6. Ingen integration på main uden brugerens særskilte samlede godkendelse.

## Testdata og reproducerbarhed
- Kode- og test-commit-SHA registreres ved hver kørsel.
- Node 20; `npm ci`; samme seed/forudsætninger inden for gentest.
- Matrix: division 0,1,2,3 × strategi cautious,balanced,aggressive × varighed 5,10,20 sæsoner = 36 scenarier.
- For hver test: navn, scenarie-ID, seed, sæson/uge ved første fejl, forventet og faktisk resultat, bestået/fejlet/ufuldstændig, R(n), log-URL, rettelses-commit og gentest.
- En grøn jobstatus er ikke alene GO: gate-log og faktiske assertions skal kontrolleres.

## H1 — R1: Lagring og datasikkerhed
T1: læs/skriv, backup, gendannelse, verificeret identitet mellem gemt og aktuel tilstand.
T2: 5 MiB simuleret kvote, gendannelse efter afvist skrivning, korrekt håndtering af valgfrie snapshots, afbrudt/korrupt gemning.
T3: 5/10/20 sæsoners arkivvækst, gentagen save/reload og kvotegrænser.
GO: ingen tabt/ulæselig aktiv gemning i obligatoriske scenarier; kvote-retry må kun accepteres, hvis endelig gemning er læsbar og identisk. Manglende grænsetest = STOP.
Evidens: `src/platform/storage.ts`, `src/platform/saveCodec.ts`, `scripts/economy-stress.ts`. Kræver selvstændige korruptions-/afbrydelsestests før H1 kan få GO.

## H2 — R2: Trupbalance
T1: spillertal, minimumsopstilling og positionsdækning under kendte forudsætninger.
T2: transfers, budget, pensionering, markedsudbud og økonomisk handleevne; test også utilstrækkeligt udbud.
T3: 5/10/20 sæsoners trupudvikling i alle divisioner og strategier.
GO: ingen solvent klub med tilstrækkelige realistisk tilgængelige spillere ender uafklaret med ikke-spilbar trup; positionskrav og særtilfælde eksplicit dokumenteret.
Evidens: `scripts/economy-stress.ts`, `src/context/GameContext.tsx`. Test-harness' egne automatiske indkøb må ikke forveksles med spillets automatiske adfærd.

## H3 — R3: Økonomisk balance
T1: beregning af indtægter, udgifter, løn, transfer, gæld og likviditet.
T2: økonomi sammen med trup og stadion; insolvens, lånebegrænsninger, sæsonskift.
T3: 5/10/20 sæsoner, kapitaludvikling og følsomhed for strategi/division.
GO: alle dokumenterede regnskabsinvarianter består; grænser for acceptabel kapitalakkumulering skal være numerisk fastlagt **før** kørsel. Ingen efterfølgende tilpasning til observerede resultater.
Evidens: `src/lib/economy.ts`, `scripts/economy-stress.ts`.

## H4 — R4: Stadionøkonomi
T1: kapacitet, tilskuertal, indtægter, driftsudgifter og opgraderingsomkostninger.
T2: samspil med gæld, budget og divisionsskift; kapacitets- og omkostningsgrænser.
T3: flerårig rentabilitet og reproducerbar følsomhedstest.
GO: beregningsinvarianter, randtilfælde og økonomisk samspil består; acceptintervaller og lovlige kapacitetstrin fastsættes før test.
Evidens: `src/lib/economy.ts`, `src/lib/economyPreview.ts`, `scripts/economy-stress.ts`.

## H5 — Overligger og integreret test
H5.1 miljø/seed/reproducerbarhed; H5.2 regression R1–R(n); H5.3 tværgående samspil; H5.4 test-af-test (falske positiver, negative og assertions); H5.5 ny integreret 36-scenariematrix; H5.6 samlet evidens og STOP/GO.
H5-kontrol foregår løbende, men formel H5-GO kan først gives efter H1–H4 GO og egen afsluttende test.
En tidligere grøn 36/36-kørsel må ikke genbruges som automatisk H5-GO.

## H6 — Endelig AP3-accept
P1–P10 hver for sig: PASS/FAIL/INCOMPLETE, log og kriterium. P10 skal udføres og bestås.
GO: 10/10 individuelt bestået, samlet tværgående vurdering bestået, H1–H5 GO, ingen åbne kritiske R(n), dokumenteret samlet rapport. Ellers STOP.

## Stopklodser og fejlregister
Hver gate skriver GO/STOP, afsluttede/påbegyndte/ufuldstændige deltests og årsager. R(n)-post: ID, første observation, alvor, reproduktion, rodårsag, rettelse, regressionspåvirkning, retest, status. STOP ændrer ikke allerede afsluttede testresultater.

## Testklar-checkliste
- [x] Arkitektur, rækkefølge og stopklodsregler specificeret.
- [x] Baseline og 36-scenariematrix identificeret.
- [x] Krav om log, fejlregister, versionering og test-af-test fastlagt.
- [ ] H1–H4 særskilte automatiserede T1/T2/T3-tests og manglende randtests implementeret.
- [ ] H3/H4 numeriske acceptgrænser fastlagt og godkendt før kørsel.
- [ ] H5-controller med indsamling af alle resultater og R(n)-journal implementeret.
- [ ] H6 P1–P10 individuelle assertions og endelig gate implementeret.
- [ ] H(n)-workflow prøvekørt og kontrolleret for korrekte STOP/GO-beslutninger.

**Klargøringsafgørelse:** Grundlag og testplan er færdiggjort; teknisk testberedskab er IKKE komplet før de åbne punkter er implementeret. Ingen H(n)-test må rapporteres bestået på baggrund af den tidligere T(n)-kørsel.
