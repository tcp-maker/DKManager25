# AP3 – gentest 10.5, trin 3/4: bred efterprøvning

**Klargjort, ikke startet.** Grundlag: [RV11](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8103850534) og [konsolideret analyse](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8103947592). Fire forsigtige/balancerede D0/D3-kandidatforløb er allerede særskilt valideret 36/36 B1/B2/B3 på 10.4. Gentest 10.5 kompletterer det diagnostiske scenariegitter på det samme seed, ikke det frosne 120-forløbs acceptprogram.

## Matrix (8 præcise matchede par)

| Oprindelig division | Manager | League-only-kontrol | League+cup-kandidat |
|---|---|---|---|
| D1 | Forsigtig Z4S3 | Ny | Ny |
| D2 | Forsigtig Z4S3 | Ny | Ny |
| D1 | Balanceret Z4 | Ny | Ny |
| D2 | Balanceret Z4 | Ny | Ny |
| D0 | Aggressiv Y3 | Ny | Ny |
| D1 | Aggressiv Y3 | Ny | Ny |
| D2 | Aggressiv Y3 | Ny | Ny |
| D3 | Aggressiv Y3 | Ny | Ny |

8 nye kandidatforløb + 8 nye matchede kontrolforløb = 16 karrierer, op til 320 sæsoner / 7.040 ligauger. For de aggressive forløb er tidlig **regelkorrekt konkurs** et gyldigt terminaludfald, men B3 evalueres fortsat. En ikke-spilbar uafklaret klub/stop er ikke PASS. De to kilde-/konfigurationsprober + 16 karrierejobs + én evidensport = 19 CI-jobs. Alle 4 tidligere 10.4-kandidatcases er referenceevidens, ikke redundante nye tests.

## Isolering og identitet

Seed `ap3-r3r4-y3-validation-02`, 5A/A120, fælles fradrag 500, position-rekruttering, cost-reduction. Kontrol: marginal udgift alene på faktiske ligahjemmekampe; kandidat: samme marginale omkostning også på faktiske afsluttede, ikke allerede afregnede pokalhjemmekampe. Posten er særskilt som `expense:cup_operations`, indgår i kasse/B2-tæller/B3, ikke i ordinære B1/B2-nævner. Begge arme logger samme gate, faktiske kamprecords, cash og ledger. Før scope-valget skal identiske runtime-kilder have identiske SHA256; efter scope-valget må præcis kost-/bogføringsregel og tilhørende validering adskille sig. Frosne manifest-, metrics- og academyRules-filer uændrede.

| Manager | Target | Reserve | Coach / akademi | Facility | Kredit | Policy |
|---|---:|---:|---:|---:|---|---|
| Forsigtig Z4S3 | 14 | 3.000.000 | 3 / 3 | 1 | Nej | expand |
| Balanceret Z4 | 16 | 2.000.000 | 3 / 3 | 2 | Nej | expand |
| Aggressiv Y3 | 18 | 500.000 | 5 / 5 | 5 | Ja (ingen automatisk sæsonstartskredit) | legacy |

Aggressiv Y3 fra [gentest 9.2, run 51967459733](https://github.com/tcp-maker/DKManager25/actions/runs/51967459733). Originale fire Y3 ZIP verificeret mod Actions SHA256 (se `scripts/ap3-r4-breadth-y3-provenance.json`); profilspec og policy bevaret. Y3s livscyklus, rekrutteringsrækkefølge og stadion/staffing-logik forbliver den tidligere G3/T3/X1/Y3-kæde. Kun den tidligere common500-korrektion appliceres i begge aggressive arme; derfor er D0/D1/D2 historiske startkapacitetsbestemte Y3-kørsler ikke samtidige direkte common500-kontroller. D3 var historisk allerede 500, men har ikke samme ugentlige rå pokalpost-instrumentering. Alle otte kontroller genkøres for ensartet rå evidens.

For forsigtige/balancerede kandidater er de fire runtime-produktfiler og diagnostic metrics byte-identiske med 10.4; stress kun suppleret med policy-/identitetslog og rapportvalidatorens divisionsområde [1,2]. Ingen nye produktsatser, tvungen investering eller ændring i testmanagerens dispositioner.

## Test- og acceptadskillelse

- Source-probes: hver scope kontrollerer alle tre manager-preparationer, frosne kilder, TypeScript, 79 enhedskontroller; 20 tidligere liga-prober, 60 statiske B5-celler og 20 B5-observationer, 224 forecast-celler i fire divisioner, 4 allerede-afregnet-celler. Matchede karrierer kontrollerer faktiske lager-/kæde-/økonomiassertions, eksakt uge-/årspostering af liga/pokal inkl. præmie, antal poster, kassereconciliation og faktisk exposure.
- B1/B2 fortsat bindende for forsigtig/balanceret (5-års vinduer S5/10/15/20); B2=0,25–3× sidste års ordinære udgift; fuld20. Aggressive B1/B2 er kun observationer. B3 ≤22/44 sammenhængende negative uger (prudent/aggressive), terminaltilstand og alle eksisterende tekniske krav uændrede. Negative tidlige reserver registreres, ingen ny grænse.
- Pair gate kræver 16 unikke gyldige rapporter, identisk manager/profile/policy/seed og SHA256 for fælles runtime. Regnskabsbro for hver matchet pair: delta slutkasse = delta øvrigt netto − særskilt pokalomkostning. Hvis terminalhorisonter er forskellige må langtidseffekt ikke fortolkes som isoleret. Registrer cash, B1/B2/B3, eksponering, sport og O separat. Teknisk grønt CI er evidenskvalitet, ikke materiel godkendelse.
- RV12 efter afslutning: selvstændig afstemning af originale rå artefakter, sammenhold med RV11 og konsolidering. Nyt diagnostisk seed foreslås først efter dette; godkendte 120 acceptkarrierer og deres seeds reserveres til særskilt faktisk produktkandidat.

## Lokal klargøringsverifikation

6/6 manager/scope runtime-preparationer udført fra ren reference. 79/79 kontroltests i begge scopes (52 tidligere + 27 nye), de 27 nye også bestået på alle seks runtime-preparationer. JS/TS-syntaks, YAML-matrix, SHA256-paritet og eksakt 10.4 kandidatdiff kontrolleret. 4/4 tidligere 10.4 rålog-replays med ny cupvalidator verificeret og afvist som kontrol; 4/4 Y3-raw evaluator-replays reproducerede historisk PASS. Dette tæller ikke som nye karrierer eller en ny RV. Fuldt TypeScript-check og live kildeprobe afventer CI, fordi fulde projektdeps ikke er installeret i lokale klargøringsmiljøet.

## Start

Forberedelsesgren `prep/ap3-r4-breadth-diagnostics`, særskilt testgren `test/ap3-r4-breadth-diagnostics`. Kun push af `scripts/ap3-r4-breadth-start.json` på testgrenen udløser workflow. Startmarkør ikke tilføjet, ingen kørsel igangsat, ingen produktændring på GitHub eller på main. AP0 forbliver overliggende; særskilte godkendelser/udgivelsesrækker bevares.
