# DKManager25 – AP3 / A0: samlet afvigelses-, rodårsags- og konsekvensanalyse
Dato: 2026-12-25. Version 1.0. Arbejdsgren: `test/ap3-final-remediation-qa`.

## Mandat og beslutningsregel
A0 er overligger for A1–A4 og eventuelle efterfølgende A5+. A0 er **ikke** en ny AP og ændrer ikke AP1–AP12 eller 4-trinsprocessen (udvikling → samlet QA/test → samlet godkendelse → integration). Et grønt CI-job er ikke en automatisk faglig balancegodkendelse. Ingen integration på `main` uden eksplicit samlet accept.

**Beslutning:** A0 = STOP (åbne observationer); H1 = STOP; AP3 = STOP. Testserierne forbliver registreret som PASS, hvor de faktisk er bestået.

## Datagrundlag
- Økonomiaudits: [51853983196](https://github.com/tcp-maker/DKManager25/actions/runs/51853983196), [51854006384](https://github.com/tcp-maker/DKManager25/actions/runs/51854006384), [51854022430](https://github.com/tcp-maker/DKManager25/actions/runs/51854022430), [51856076256](https://github.com/tcp-maker/DKManager25/actions/runs/51856076256), [51856197909](https://github.com/tcp-maker/DKManager25/actions/runs/51856197909): **60/60 jobs PASS**, fem kørsler af 12 scenarier, ikke 60 forskellige scenarier.
- Seneste audit [51856197909](https://github.com/tcp-maker/DKManager25/actions/runs/51856197909), commit `24088381`: alle 12 joblogs' sidste `result`-post er kontrolleret. Samtlige afslutter sæson 20, status `complete`, `finalDebt=0`. Rå observationer findes også i [H1-konsolideringen](./ap3-h1-konsolideret-stop-go-v1.1.md).
- H1-lagring [51856197886](https://github.com/tcp-maker/DKManager25/actions/runs/51856197886): 3/3 jobs PASS, uden at alle H1-acceptkrav dermed er opfyldt.

## Analyseprotokol (anvendes på alle A-afvigelser)
1. **Observation:** Angiv job/run/SHA, reproducerbare input, forventet og faktisk udfald, samt sæson/uge.
2. **Verifikation:** Genskab samme scenarie; sammenlign mindst én målrettet variation, når relevant. Skeln fejl, advarsel og accepteret modeladfærd.
3. **Rodårsag:** Afprøv separat kodefejl, parameterubalance, modelbegrænsning og testhul; noter understøttende og modstridende evidens.
4. **Konsekvens:** Vurder påvirkning på likviditet, insolvens, trupbalance, progression, lagringsintegritet og spilleroplevelse; undersøg krydsvirkninger.
5. **Tiltag:** Fastlæg målbare acceptkriterier **før** ændring. Ret kun verificerede årsager; registrér eventuelle designbeslutninger.
6. **Gentest:** Målrettet reproduktion → samlet A1–A4 regression → relevant H1/H2–H6-gate → analyse af både PASS og FAIL.
7. **Beslutning:** Klassificér som bekræftet kodefejl, bekræftet ubalance, acceptabel variation eller uafklaret. En enkelt kritisk uafklaret afvigelse holder A0 i STOP.

### Foreløbig prioriteringsmetode
Vurder K (konsekvens), U (udbredelse), V (varighed), S (evidenssikkerhed) hver 0–5. Prioriteringsindikator `A=0,35K+0,25U+0,20V+0,20S`. Scoren er et **arbejdsværktøj**, ikke en statistisk fejlrisiko; lav evidenssikkerhed må ikke maskere mulig alvorlig skade. Brug foreløbig *høj undersøgelsesprioritet* for A1–A4, men fastsæt ikke numeriske delscorer uden verificerede kriterier.

## A2 – Negativ likviditet uden registreret gæld (første rodårsagsspor)
**Observeret:** Startdivision 2, aggressiv strategi, sæson 20: `cash=-3.611.591`, `finalDebt=0`, `equity=14.753.409`, `players=17`, `status=complete`. Checkpoints: sæson 1 `cash=-9.227.864`; sæson 5 `-11.957.534`; sæson 10 `-7.835.821`; sæson 15 `-3.599.116`; sæson 20 `-3.611.591`. Negativ likviditet er altså langvarig, ikke blot én slutmåling.

**Foreløbig teknisk undersøgelse:** `scripts/economy-stress.ts` registrerer `negativeWeeks`, men den afsluttende R1/R2-gate kræver læsbar lagring, korrekt økonomijournal/gæld og ingen *solvent* klub blokeret af en uspillelig trup. Der ses ingen generel assertion om, at en gennemført karriere skal have ikke-negativ kontantbeholdning. `src/context/GameContext.tsx` benytter særskilt insolvens-/konkursvurdering og viderefører `economy.isBankrupt` som permanent tilstand. **Derfor er `cash<0` og `debt=0` ikke i sig selv bevis for kodefejl**: kontanter og lånegæld er forskellige regnskabsstørrelser, og konkurs kan afhænge af flere forhold end likviditet.

**Åbne hypoteser:** (H2.1) negativ likviditet er tilsigtet inden for insolvensmodellen; (H2.2) kredit-/konkursregler tillader utilsigtet langvarigt underskud; (H2.3) aggressiv investeringsadfærd skaber urealistisk likviditet; (H2.4) CI mangler en faglig likviditetsgate. Ingen hypotese er endnu endeligt bekræftet.

**Næste reproduktion:** Log `budget`, `economy.debt`, `economy.isBankrupt`, bestyrelsesstatus, kriseuger, egenkapital, løbende pengestrømme og investeringer ved hvert sæsonskifte i division 2/aggressive; sammenhold med tilsvarende cautious/balanced. Inspicér den faktiske insolvensregel og dokumentér dens tilsigtede grænser, før der indføres ny assertion.

## A1 – Formueakkumulation
**Observeret:** Ni af 12 scenarier slutter med over 100 mio. kr. kontant; cautious på tværs af fire startdivisioner slutter mellem ca. 161 og 169 mio. kr. I division 3/balanced stiger driftsmarginen fra `-0,106` i sæson 1 til `0,682` i sæson 20, mens løn/indtægt falder fra `0,873` til `0,173`.

**Hypoteser:** Indtægter vokser hurtigere end løn og øvrige omkostninger; transfer- og stadioninvesteringer absorberer for lidt kapital; sportslig progression skaber ubalanceret indtægt. **Ikke afgjort** om akkumulering er uhensigtsmæssig: forventede 20-årsøkonomiske mål skal først fastlægges.

**Næste test:** Beregn pr. sæson vækst i indtægter, lønninger, drift, transfers, investeringer, cash/equity og trupværdi. Sammenlign strategi og division; opstil alternative acceptable intervaller før kalibrering.

## A3 – Trupbalance
**Observeret:** Division 0/balanced slutter med **7** spillere og 165.260.600 kr. i kontanter; division 2/balanced med **10** spillere og 161.126.200 kr. i kontanter. Spillet kan tillade kampstart med minimum fire spillere, men dette er ikke lig med sportslig eller langsigtet trupbalance.

**Relevant kodeobservation:** `scripts/economy-stress.ts` forsøger at fylde op til 11 før kamp, når klubben er solvent og har råd, og kontrollerer 11/positionsdækning i visse tilfælde. En kommentar i scriptet angiver, at **pensionering efter sidste sæson kan reducere sluttruppen legitimt**. Sluttrup på syv beviser derfor ikke uden videre en fejl i ugentlig holdopstilling. Der skal måles **før kamp** og **efter sæsonafslutning** separat.

**Næste test:** Log trupstørrelse og positionsdækning før hver kamp og efter pensionering; antal tilgængelige transfers, økonomisk råderum og antal ubesatte roller. Afklar om sluttrup på syv er en terminal sæson-effekt eller vedvarende underskud.

## A4 – Lagringskvote og retry
**Observeret:** I de 12 seneste auditjobs ses **3 primære kvoteafvisninger pr. scenario** og omtrent 480–597 samlede kvoteafvisninger pr. scenario. Samtlige afslutter med læsbar primær gemning og PASS. Det tyder på håndteret kvotepres, men kan indebære performance- og lagringsrisici.

**Næste test:** Opdel afvisninger i primær gemning, backup og historik; mål retry, varighed, slettet valgfri historik og uafhængig før/efter-tilstand. Udfør negativ gate-kontrol. H1-T6 skal verificere separat in-memory-reference mod persisted state, ikke blot to dekodninger af samme gemning.

## A0 – Tværgående årsagshypoteser
- **A1 ↔ A3:** Høje kontanter og lille trup kan skyldes transferbeslutninger eller terminal pensionering, ikke nødvendigvis for lavt transferbudget.
- **A1 ↔ A2:** Forskellen mellem cautious/balanced og aggressive kan afspejle investeringsprofil snarere end et fælles regnskabsbrud.
- **A2 ↔ A4:** Langvarig økonomisimulering kan øge lagringsvolumen, men ingen direkte årsagssammenhæng er påvist.
- **Testhul på tværs:** Grøn CI-gate validerer primært indbyggede assertions; faglige balancegrænser og uafhængig state-integritet kræver egne gates.

## Næste kontroller og leverancer
1. A2: instrumenteret reproduktion af insolvensforløb, dokumenteret konkursregel, årsagsafgørelse.
2. A1: 20-års økonomiske vækst- og pengestrømsprofiler, acceptable grænser.
3. A3: før-kamp vs. efter-sæson trup- og positionsanalyse.
4. A4/H1: kvote-/retry-klassifikation og uafhængig state-integritetsgate.
5. A0: tværgående sammenholdelse, én samlet regressionstest, beslutning og eksplicit brugeraccept.

**Status ved oprettelse:** Analysemodel etableret og indledende kode-/logbaseret diagnose udført. Ingen spilbalanceparametre ændret. Ingen nye målrettede reproduktionskørsler startet. H1/AP3 fortsat STOP; `main` uændret.

## Konsolidering II – 36/36 nye jobs, 96/96 historisk
Kørsler 51858012965, 51858090122 og 51858741561: alle 36 jobs afsluttet PASS. Historisk 96/96 jobs, otte gentagelser af 12 scenarier × 20 sæsoner (1.920 nominelle simulerede sæsoner). Rå slutposter fra alle 36 nye jobs gennemgået. De tre nye kørsler reproducerer de samme 12 slutkontantbeløb, trupstørrelser og kvoteafvisninger som tidligere audit 51856197909. De to seneste kørsler bruger samme seed `ap3-audit` og giver identiske negativeWeeks og øvrige sammenlignede felter. Dette viser reproducerbarhed, ikke statistisk uafhængighed eller robusthed over forskellige seeds.

| Startdivision | Strategi | Slutkontanter kr. | Negative uger / 440 | Sluttrup | Driftsmargin slut | Kvoteafvisninger |
|---|---|---:|---:|---:|---:|---:|
|0|cautious|169130400|0|11|72,3 %|481|
|0|balanced|165260600|0|7|75,5 %|518|
|0|aggressive|111769941|174|16|59,9 %|557|
|1|cautious|163630500|0|11|72,3 %|508|
|1|balanced|172728700|0|11|71,6 %|480|
|1|aggressive|58090190|292|17|58,6 %|597|
|2|cautious|164433100|0|11|71,8 %|535|
|2|balanced|161126200|0|10|70,8 %|490|
|2|aggressive|-3611591|408|17|14,2 %|487|
|3|cautious|161246450|0|11|71,3 %|501|
|3|balanced|142368900|0|11|68,2 %|553|
|3|aggressive|80105185|217|17|57,0 %|548|

**A1:** 9/12 over 100 mio. kr.; alle 8 cautious/balanced scenarier har slutmargin 68,2–75,5 %. Strategiens betydning er tydelig i denne matrix, men kausalitet kræver kontrolleret variation.
**A2:** Alle fire aggressive scenarier har negative uger, samlet 1.091/1.760 (62,0 %), mod 0/3.520 for de øvrige. Division 2/aggressive: 408/440 (92,7 %), minimum -13.625.312 kr., maksimal lånegæld 7.034.507 kr., slutgæld 0, slutegenkapital 14.753.409 kr. Positiv egenkapital udelukker ikke likviditetskrise. Undersøg konkursregel og finansiering af negativ kasse før ændring.
**A3:** 8/12 sluttrupper har mangler relativt til testens positionsmål; 2/12 har under 11 spillere. Alle 4 cautious har ingen registrerede positionsmangler ved slutmåling. Terminal pensionering og før-kamp dækning skal adskilles. Division 0/balanced har 358 økonomisk tilgængelige markedsspillere ved slutmåling.
**A4:** 6.255 kvoteafvisninger pr. 12-scenarie-matrix (sum af rapporterede tællere), heraf 36 primære kvoteafvisninger registreret separat; overlap mellem tællere må ikke antages uden kodekontrol. Ingen observeret afsluttende teknisk testfejl; performance og uafhængig state-integritet fortsat åbne.

**A0-beslutning:** Gentagelserne bekræfter observationerne, men lukker ikke årsagerne. Næste test skal tilføre information: varieret seed, målrettet insolvens-/likviditetslog, før/efter-pensionering, kvoteklassifikation og uafhængig state-reference. H1–H6 og P1–P10 skal verificeres efter deres egne acceptkrav. A0/H1/AP3 STOP. Ingen balanceændringer eller integration på main. Dokumentationscommit kan automatisk udløse endnu en audit; dette er ikke en ny målrettet test.

## Godkendt udvidelse – A0-krydstestmodel
Brugergodkendt 25. december 2026. Fire individuelle diagnoser A1–A4, seks parvise krydstests K1=A1×A2, K2=A1×A3, K3=A1×A4, K4=A2×A3, K5=A2×A4, K6=A3×A4; fire tredobbelte kombinationer og én samlet firedobbelt kombination. Prioritér K1, K2 og K4. Maksimalt nominelt 15 kombinationer × 12 scenarier = 180 scenariekørsler × 20 sæsoner = 3.600 simulerede sæsoner, ikke et obligatorisk kørselsantal. Hver krydstest skal definere hypotese, kontrollerede variable, relevante varierede seeds, målepunkter og acceptkriterier før kørsel; fælles observation alene er ikke kausal evidens. Fravalg af redundante kombinationer begrundes. Efter diagnoser og krydstests: konsolideret rodårsagsanalyse, eventuelle rettelser, regression og A0 STOP/GO. H1–H6 og P1–P10 bevarer egne acceptkrav. Godkendelsen gælder metode, ikke testresultater eller integration. A2-D1 instrumentering commit 708af8d8; krydstests endnu ikke implementeret. AP3 STOP; main må ikke integreres uden samlet godkendelse.

## A(n) isoleret test og gentest – godkendt adgangsregel
A1–A4 testes isoleret mod på forhånd fastlagte kriterier. Registrér commit, seed, fixture, forventet og faktisk resultat, PASS/FAIL og fuldførelsesgrad. Ved FAIL: lokalisér årsag, ret i kladde efter relevant beslutning, gentest samme fixture og relevante negative kontroller. Ingen verificerende krydstest før alle deltagende A(n)-kilder er 100 % bestået på relevant revision. Diagnostisk krydstest kan anvendes til fejlfinding, men tæller ikke som godkendelse. A2-D1 først; teknisk diagnostik-PASS er ikke økonomisk accept. A1: kontrolleret indtægts-/udgiftsafstemning og strategi/seed-variation; A2: likviditetsklassifikation, egenkapital, konkursgrænse og gældsafstemning; A3: før-kamp versus efter-pensionering, positionsdækning og økonomisk tilgængelighed; A4: kvoteafvisninger, recovery og uafhængig state-reference. Materielle balancegrænser kræver særskilt fastlæggelse før accept. A0/AP3 STOP; ingen main-integration.
