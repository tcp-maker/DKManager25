# AP3 – Rodårsagsanalyse efter RV13 (RCA13)
27. december 2026 · Afgrænset diagnostik på allerede indsamlede data. **Ingen ny spilsimulation, ændret acceptgrænse, produktændring eller integration.**

## 1. Kildehierarki, metode og afgrænsning

- Overordnet styring: [AP0 og arbejdspakker, issue #106](https://github.com/tcp-maker/DKManager25/issues/106); AP1 verificeres/udgives før AP1+AP2, og først derefter AP1+AP2+AP3. Selvstændige godkendelsesporte.
- [RV11/RV12-konsolidering](AP3-RV11-RV12-konsolidering.md), [låst kandidatplan](AP3-kandidat-acceptplan.md), [regressionseftersyn](AP3-kandidat-regressionseftersyn.md), [RV13](AP3-RV13.md) og [RV13 maskinresultat](AP3-RV13-results.json). Analysen sammenholder det forbedrede produkt med de uændrede bindende acceptkrav; ingen retrospektiv fjernelse af fejlede tests.
- [Run 52067552696](https://github.com/tcp-maker/DKManager25/actions/runs/52067552696) på [revision 6e598396](https://github.com/tcp-maker/DKManager25/commit/6e59839670b2d73449db46170565b8b77baa4797); 73/73 arkiver verificeret af RV13, 72 karrierelogs (59 fulde, 12 konkurs, én blokering), 1.256 ledgers og 27.554 ugeposter for både liga og pokal.
- Kode på den faktisk testede revision: [profilregler](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L36-L41), [købsrangering](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L98-L102), [kredit](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L164-L168), [løbende købbarhed](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L194-L204), [rekruttering og nødvalg](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L263-L287), [sæsonstart](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L505-L505), [investeringer og genopretning](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/economy-stress.ts#L541-L619), [R2-købsprædikat](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/ap3-r2-policy.ts), [økonomi](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/src/lib/economy.ts), [lån](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/src/lib/loans.ts), [classifier](https://github.com/tcp-maker/DKManager25/blob/6e59839670b2d73449db46170565b8b77baa4797/scripts/ap3-candidate-material-metrics.mjs).
- Nyt [analyseprogram](../scripts/ap3-rv13-root-cause.py) kontrollerer RV13-filens SHA-256, hver af de 72 karriere-ZIP og career.log SHA-256, summerer faktisk bogførte poster og afstemmer startkasse + sponsor, medie og ligabilletter − ordinær drift/løn/coach/akademi + nettopokal + nettotransfers + stadion/faciliteter + nettolåneprovenu − renter = slutkasse for hele ledgers og ved hvert fuldført B2-kontrolpunkt. B2 = ultimo kasse / sidste års ordinære udgifter; bånd 0,25–3. To programkørsler gav byte-identisk [maskinresultat](AP3-RV13-rodsaarsagsanalyse-results.json), SHA-256 cfae520cab6624f775213d7c33f94d86eca7542228a3564cc95012d7ad74a4af. Reproduktion: python scripts/ap3-rv13-root-cause.py RAW_DIR docs/AP3-RV13-results.json OUTPUT.
- Protokol: adskil observeret regnskabseffekt, mekanisme i kildekoden, mulig rodårsag og endnu uprøvet løsning. Sondring mellem bindende produktaccept og diagnostik. Alle 72 scenarie-ID'er bevares; 51 registrerede forskellige ugepostsekvenser. Kontrol viser identiske broer, B2-vinduer og slutkasse/gæld/egenkapital inden for hvert af de 21 dubletpar. De er ikke 51 statistisk uafhængige observationer. Maskinresultatet indeholder også en sammenfatning med én repræsentant pr. sekvens.

## 2. Observeret mekanisme A: tidlig lav reserve i balancerede forløb

53 B2-undergrænseafvigelser; 34 ligger præcis ved S5, alle i balanceret profil (D0 12, D1 12, D2 4, D3 6). 22/34 har negativ kumulativ ordinær drift, 12/34 ikke-negativ. Medianunderskud i forhold til minimumsreserve 836.400 (spilkr.; interval 161.135–2.629.150), median ordinær nettodrift S1–5 −2.029.900, median nettotransferudgift 9.070.000, median anlægsudgift 1.450.000, median nettopokal +553.300. Medianerne er beregnet separat og må ikke summeres til en medianbro.

Statiske følsomheder, **ikke** kontrafaktiske simulationer:
| Uændret bogføringsforløb, mekanisk korrektion | S5 lave (34) | Alle lave B2-punkter (53) |
|---|---:|---:|
| Tilbageført anlægsforbrug når den oprindelige nedre kassegrænse | 25 | 37 |
| Tilbageført nettotransferforbrug når den oprindelige nedre kassegrænse | 34 | 53 |
| Fjernet faktiske liga-/pokalafgifter, med ligaafgift trukket ud af årets B2-nævner, når nedre reserve | 34 | 49 |
| Samme afgiftstilbageførsel ligger inden for begge reservegrænser | 34 | 38 |

Fire af de 53 lave punkter havde ingen A120/500-afgift. 31/53 havde ikke-negativ ordinær drift over det hidtidige forløb. Tilbageførslerne overlapper; en klub kan ikke undvære trup, og et ændret gebyr ville ændre efterfølgende beslutninger, resultater og tilskuere. **Ingen kausal effektstørrelse eller anbefalet sats udledes af denne tabel.**

### Match mellem stadionpolitikker, samme division, seed og managerprofil
For både hold→expand og hold→adapt: 5/12 tidligere beståede S5-punkter bliver FAIL; 6/12 FAIL→FAIL, 1/12 PASS→PASS, nul FAIL→PASS. De to sammenligninger overlapper (ni expand/adapt-forløb identiske). D3 balanceret seed A: hold kasse 4.801.200, reserve 0,82458; expand kasse 1.003.000, reserve 0,131873. Differencen −3.798.200 består af −1.000.000 stadion, −1.520.000 nettotransfers, −1.158.200 ordinær nettodrift, −120.000 nettopokal. Øvrige brokomponenter 0. Den direkte anlægsudgift er kun en del af forskellen; efterfølgende sport og rekruttering er ikke holdt konstant. Expand kræver efterspørgsel > kapacitet og kasse efter 500.000 investering ≥ fast profilreserve, ikke dokumenteret dækning af hele fremtidige drifts- og trupforpligtelser. B5 statisk marginalbalance 60/60 PASS er således forenelig med dynamisk lav reserve.

**RCA-A:** Regnskabsevidens med høj sikkerhed: kapitalforbrug og ordinær drift kan tilsammen bringe reserve ned. Koden støtter hypotesen om utilstrækkelig intertemporal likviditetsstyring (førstegangs-/nødkøb, investering og faste mål), men de relative årsagseffekter af managerregel og produktbalance er ikke isoleret. En lille kontrol af projekteret reserve før stadioninvestering er mere informativ end en ny bred afgiftssimulation.

## 3. Observeret mekanisme B: sent, for højt reserveforhold

9 B2-overgrænseafvigelser i fem forsigtige D0/D1-forløb (4 ved S15, 5 ved S20); alle ni med positiv kumulativ ordinær drift og uden stadion-/facilitetsinvesteringer. Overskydende kasse over 3× sidste års ordinære udgift 101.980–9.371.530, median 5.686.780. D1 forsigtig seed A S20: kasse 30.113.530, B2 4,35544, 9.371.530 over øvre grænse, 20-årig ordinær nettodrift +29.767.900 og nettotransfer −19.737.170. Kilden foreskriver target 11, coach 0, akademi 0, facilitetsniveau 1; ikke en generel aktiv kapitalallokering. Fjernelse af afgiften ville på uændrede bogføringsforløb gøre alle ni øvre afvigelser større.

**RCA-B:** Positiv løbende drift og manglende kapitalanvendelse er den observerede akkumuleringsmekanisme. Det er ikke i sig selv bevist, at sparsommelig spilleradfærd er en produktfejl. B2-øvregrænsen er stadig bindende og de ni punkter er reelle FAIL. Senere analyse bør skelne mellem realistiske investeringsmuligheder og hensigten med øvre reservegrænse; ingen kunstig tvangsudgift eller ændring af grænse for at få grøn test.

## 4. Observeret mekanisme C: tidlig aggressiv likviditetskrise

Alle 12 aggressive karrierer får negativ kasse i S1 uge 2–3:
- Rekrutteringsudgift ved første fill 14,29–18,65625 mio., median 16,56 mio.; S1 lån 5,5–9,4 mio., median 6,85 mio.; umiddelbar kasse efter rekruttering 0,71–5,74375 mio., median 1,54 mio.
- Ordinær netto S1 −5,2131 til −3,4974 mio., median −4,7215 mio.; hele karrieren −24,5176 til −17,1748 mio. Den samlede spillerløn, coach og akademi udgør median 125,08 % af ordinær indtægt (94,33–164,97 %). Lånerenter 0,954–1,823 mio.; alle 12 har nul gæld ved den observerede konkurs. Det er ikke terminal, ubetalt hovedstol, men kasse- og driftstab; tidlig afvikling af lån bidrager til likviditetspresset.
- Efter mekanisk tilbageførsel af ligaafgift er kumulativ ordinær drift stadig negativ i alle 12 (−18,0804 til −8,1256 mio.); tilbageførsel af både liga- og pokalafgifter giver stadig negativ terminal kasse i alle 12. Tre aggressive D3-forløb betalte slet ingen A120/500.
- Eksempel D3 seed A: startkasse 9,5 mio., sæsonstartlån 5,5 mio., køb 14,29 mio., rest 710.000; negativ kasse uge 2 −278.900, hovedstolsafdrag 275.000. S1 indtægt 5.748.000, løn 6.395.400, drift 650.000 og coach/akademi 1.100.000 hver, ordinære udgifter 9.245.400. Nettodrift −3.497.400, nettopokal +75.000, renter −525.000, nettolåneprovenu 0 (hovedstol fuldt afdraget). Slut S1 kasse −8.737.400; konkurs S5 uge 4, terminal kasse −22.108.863, ingen A120/500-afgift.

**RCA-C:** Meget stærkt dokumenteret kombination af kapitalbinding, strukturelt for høje faste udgifter ift. indtægt og tidligt gældsservicepres. Kilde: aggressiv profil låner hele tilbuddet ved sæsonstart hvis gæld er nul, rangordner efter høj ASI, target 18 uden balanceret profils løbende wage-screen, coach/akademi 5; reference-mode reducerer ikke frivilligt coach/akademi ved negativ kasse. Produktets 20-ugers minimumsafdrag og renter forstærker tidligt pres. En afgiftsreduktion alene kan derfor ikke forklare hele problemet. At produktet tillader en risikofyldt strategi er ikke automatisk bevis for at låne-, løn- eller konkursregler er defekte; krav til bæredygtighed under låst aggressiv profil skal fortsat håndteres, og effekten af hver mekanisme skal isoleres.

## 5. Observeret mekanisme D: trupfornyelse, forsigtig D3 seed A

[FC Helsingør-job](https://github.com/tcp-maker/DKManager25/actions/runs/52067552696/job/160995039135). 96 pensioneringer, ingen akademisignings. I S5–S8 samt S14–S16 pensioneres 11 i hvert år; flere sæsonstarter uden tilbageværende spillere. Kildeprofil target 11, coach/akademi 0, købsrangering pris + 22 ugers løn pr. ASI, intet eksplicit aldersled og under XI kan nødrekruttering omgå ordinær alders-/reserveselektion. Ingen bevis for at pensionsfunktionen generelt er fejlbehæftet.

| Tidspunkt | Kasse (spilkr.) | B2 |
|---|---:|---:|
| S5 afslutning | 7.893.000 | 1,6687 |
| S10 afslutning | 694.330 | 0,13427 |
| S15 afslutning | 193.810 | 0,04061 |
| S16 afslutning | −661.487 | — |
| S17 uge 1 terminal | −242.231 | — |

Gennem S15 var akkumuleret ordinær drift +4.544.800, men nettotransfers −15.210.514; startkasse 9,5 mio., nettopokal +1.575.000, renter −215.476, ingen anlægsudgift/nettolån. S15 sæsonfill: køb 8 ud af 11 ønskede; S16 sæsonfill køb 2 (efterfølgende nødvalg separat). I S17: 0 spillere, 401 på markedet, 0 købbar, trods terminal egenkapital +838.513. Nødlån på 419.256 afstemmer terminal kasse/gæld med S16, men mangler separat terminal transaktionsledger (RV13's uændrede evidensforbehold).
 
**RCA-D:** Alderskohorter + gentagne påkrævede nyanskaffelser + manglende akademitilgang + utilstrækkelig kontant reserve er en stærkt underbygget mekanisme for den observerede blokering. Det er ikke en falsk afvisning fra fire-spiller-/kædereglen. Det er et reelt nul-spiller-scenarie, som samtidig afdækker et særskilt instrumenteringsproblem. Hypotese til isoleret kontrol: en eksplicit aldersspredning/fornyelsesstrategi (hold øvrige forhold faste); senere produktvurdering af realistisk mulighed for at forny trup ved positiv egenkapital. Testmanagerens manglende kapitaldisciplin er ikke alene nok til at erklære produktet sundt.

## 6. Sammenhold B1, B2, B3, B5 og tidligere RV

B1: seks lave marginer. Balanceret D0 seed B, legacy/hold/expand har samme S1–5 ordinære I 41.229.000 og E 46.761.600 (−13,42 % margin); adapt I 40.588.000, E 45.662.400 (−12,50 %). Forsigtig D3 A S6–10 −0,64 %, D3 C S11–15 −1,81 %. Ingen scenarieafvisning alene B1. B3: 12 aggressive konkurser (87–134 fortløbende negative afregningsuger) samt de tre ækvivalente D0 B balancerede tilfælde (55 uger) og forsigtig D3 C (36 uger). Underliggende B1/B3-mønstre således forbundet med de samme dokumenterede drift-/reserveproblemer; ingen særskilt ny unik årsag udledt alene af kriteriestatus. B5 60/60 statiske kontroller og ugeafgifter korrekt afstemt i RV13. H5/P10 er ikke afviklet; kan ikke godkendes indirekte.

RV11/RV12 12/12 kandidatforløb og 76/76 diagnostiske kontroller brugte andre managerprofiler Z4S3/Z4/Y3 (projekteret reserve, prioriteret investering, ingen automatisk fuld sæsonstartskredit) og ét diagnostisk seed. RV13's låste referenceprofiler og tre reserverede seeds/strategier giver et andet forsøgsdesign. Det er plausibelt at styringspolitik betyder meget; den observerede forskel kan ikke tilskrives managerprofil alene, fordi flere forhold varierer. Ingen ændring af den oprindelige acceptmatrix uden godkendelse. AP3's konkrete forbedringspunkter (økonomisk balance, stadion, drift, finansiering og trupbalance; P/H-dækning efter manifestet) adskilles fra testmanagerforbedringer og evidensinstrumentering.

## 7. Prioriteret næste beslutning (ikke startet)

Fælles strukturel hypotese: den økonomiske model og den låste testmanagers beslutninger kobles ikke konsekvent til budget/forpligtelser over tid og til trupfornyelse. Det er en arbejdshypotese, ikke et bevist enkelt topdesign-problem. **Vi må ikke justere en global sats eller omskrive testen som genvej til 100 %.**

| Diagnosespor | Frosset kontrolcase | Næste isolerede faktor / vurdering |
|---|---|---|
| C, først | Aggressiv D3 A, legacy (nul gebyr) | Særskilt løbende lønbudget-screen (lån, investering, seed og andre profiler uændret). Hvis nødvendigt senere separat forsøg med kreditvalg. Kort tidlig diagnose, kasse/afdrag/drift og faktisk rekruttering. |
| A | Balanceret D3 A, expand (hold eksisterer som sammenligningsgrundlag) | Projekteret reserve før hvert stadiontrin; ellers identisk. S1–5, efterspørgsel, investering, kasse, nettodrift, transfer og B2. |
| D | Forsigtig D3 A, legacy | Eksplicit aldersspredning i rangeringen, ellers samme økonomi/akademi; tidligt cohort-signal og fuld horisont ved behov. Instrumentér separat terminal ledger (ingen ændret spilmotor). |
| B | Forsigtig D1 A, legacy | Først statisk vurdering af realistiske, afkastbegrundede investeringer og sparepolitik; mål ved S15/S20. Eventuel kontrolleret enkeltændring kun efter valg af legitim politik (ikke tvangsforbrug). |

Før start: godkend en særskilt diagnostisk forsøgsplan med forhåndsdefineret hypotese, uændret revisions-/seed-/starttilstand, én faktor ad gangen, baseline-identitet, og objektive målinger; kortest informationsgivende horisont. Genbrug de validerede baselines, hvis samme betingelser kan garanteres, ellers reproducer dem. Diagnosetest må ikke sidestilles med formel accept. Hvis resultatet implicerer et produktforhold, specificeres og godkendes ændring af det konkrete forbedringspunkt før implementering. Hvis resultatet implicerer testdesign, dokumenteres hvorfor og hvilken ny, lige så bindende eller stærkere evidens der kræves; intet kriterium lempes stiltiende. Efter rettelser én samlet låst accepttest (inkl. rest H5/P10 og planens øvrige AP3-dækning), rådatavalidering og separat samlet brugergodkendelse. AP0-portene, P1–P10 individuelt og samlet, og praktisk enhedsverifikation bevares.

**Status:** RCA13 gennemført som observations- og kildekodeanalyse. Ingen eksperimentel kausal verifikation, ny gentest, ændring af produkt eller reference-manager, AP3-godkendelse eller main-integration. Næste port er valg/godkendelse af en målrettet diagnostisk plan.
