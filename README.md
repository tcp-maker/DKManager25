# DKManager25

DKManager25 er en dansk React + TypeScript prototype, hvor du vælger en klub og styrer trup, transfermarked, kampe, stadion og gemte fremskridt i både browseren og en Android-wrapper via Capacitor.

## Hvad fungerer nu

- Klubvalg på tværs af Superliga, 1. division, 2. division og 3. division med 12 klubber i hver (48 hold i alt)
- Fælles game state for klub, spillere, økonomi, fans, stadion og ugeforløb
- Holdspecifikke, deterministiske spillerpuljer med positionsfordeling, ASI, roller, skills og værdi; nye managers starter uden spillere
- Transferflow for køb, sætte til salg, annullere salg og sælge med budgetopdatering
- Stabil dobbelt round-robin ligaplan med 22 spillerunder pr. division, som kun ændres ved ny uge
- Kampsimulering med 45 minutters første halvleg, 15 minutters pause og 45 minutters anden halvleg (kampuret slutter ved 90), konsistente scorelinjer og anvendte konsekvenser i game state
- Stadionudvidelser med kapacitets- og budgetopdatering
- Separate Klub- og Økonomi-sider: klubidentitet, bestyrelse og stadionestimater under Klub; finansiering, sæsonbalance, transaktionslog, lønninger, sponsorindtægter, gæld, renter og egenkapital under Økonomi
- Robust `localStorage`-indlæsning med validering og fallback til standarddata
- Minimal service worker og manifest, så den eksisterende PWA-intention ikke fejler ved registrering
- Android-projekt via Capacitor, så webspillet kan pakkes som mobil-app
- Android-venlig navigation med hardware-tilbageknap mellem faner og native statuslinje-farver
- Native gemning på Android via Capacitor Preferences og mere brandet splash-/ikonoplevelse

## Gameplay- og state-model

Spillet bruger én delt state i `src/context/GameContext.tsx`.

State indeholder:

- valgt klub (`selectedClub`, typen `Club`)
- spillertrup (`squad: { clubId, players }`), hvor `players` er et spillerregister
- tilgængelige transfers (`transferMarket`), gemt som spillerregister; køb/salg flytter samme ID mellem marked og trup
- budget
- økonomi (`economy`) med gæld, transaktioner, stadionværdi, rente og bestyrelsesstatus
- antal fans (`fanCount`)
- fan mood (`fanMood`)
- stadionkapacitet (`stadiumCapacity`)
- sæson (`season`) og uge (`week`)
- historik over ligakampe (`leagueMatches`) for alle sæsoner
- sæsonarkiv (`seasonHistory`) med sluttabel og slutplacering for hver afsluttet sæson
- antal stadionudvidelser (`stadiumUpgrades`)

Topnavigationen er **Trup, Transfer, Kampe, Stadion, Klub, Økonomi og Tabel**. De eksisterende genveje **1–6** bevares (**5** åbner Klub, **6** åbner Tabel); **7** åbner Økonomi. **Trup** viser kun den aktive, gemte spillertrup med positionsantal, ASI, individuelle værdier og spillerdetaljer – ingen bestyrelse, klubøkonomi, samlet trupværdi eller lønmasse. Spillerregister, gemte trupper og transferopdateringer er uændrede.

**Klub** viser klubidentitet, fans og stadionaktivitet. **Økonomi** viser lønmasse, bestyrelsens økonomiske vurdering, finansiering, økonomi/sæsonbalance, indtægts-/udgiftskategorier og seneste transaktioner. Begge sider bruger den samme gemte game state; navigation nulstiller ikke spillet. **Stadion** bruges fortsat til udvidelser. URL-hash og sti understøtter `club`/`klub` til Klub (`#club`) og `economy`/`okonomi`/`økonomi` til Økonomi (`#economy`). Android bruger samme webnavigation.

**Sæsonbalance** er indtægter minus udgifter for den aktuelle sæsons bevarede bogføringer. Lån, afdrag, transfers og stadioninvesteringer indgår: tallet er pengestrøm, ikke et revideret overskud. De seneste 180 transaktioner bevares som detaljerede bilag, og alle ældre beløb arkiveres pr. sæson, uge, kategori og retning. Tidligere slettede posteringer i ældre saves kan ikke genskabes og markeres som ufuldstændige.

**Estimeret gennemsnitligt tilskuertal** beregnes som bevaret billetsalg divideret med den fælles billetpris (150 kr) og antal forskellige bogførte billetuger i sæsonen. Visningen angiver sæson, ugeinterval og antal bevarede perioder. Kun uger med planlagt ligahjemmekamp medregnes; historiske udebilletindtægter ændrer ikke den eksisterende kasse. Ældre beløb indgår via ugearkivet; kun allerede slettet historik fra gamle saves kan mangle. Uden billetsalgsperioder vises **Endnu ingen tilskuerhistorik** og et særskilt aktuelt estimat `min(fans, kapacitet)`. Belægning sammenholdes med den nuværende kapacitet og vises som en tilgængelig indikator fra 0–100%; historiske kapaciteter og tilskuertal pr. kamp registreres ikke.

Spilflowet er:

1. Vælg en klub i Superliga, 1. division, 2. division eller 3. division
2. Modtag divisionens startbudget (Superliga: 15 mio., 1. division: 12 mio., 2. division: 10,5 mio., 3. division: 9,5 mio. kr.), og køb 8–20 spillere på transfermarkedet
   - Inden første kamp viser Trup og Transfer, hvor mange spillere der mangler, budgettet og næste handling. Med færre end otte spillere åbner Transfer direkte på købslisten, sorteret efter laveste købspris; sorteringen kan ændres.
3. Vælg først formation og derefter mindst 8 og højst 11 spillere på formationens konkrete pladser. Vælg taktik og gennemgå sandsynlighederne før kampstart.
   - Vælg mellem 4-4-2, 5-3-2, 3-5-2, 4-1-2-1-2 (diamant), 4-3-3 og 4-2-3-1. En anbefalet startopstilling er frivillig; spillere kan vælges manuelt. Ved formationsskift omplaceres de allerede valgte spillere, uden at automatisk indsætte reserver. Seneste formation og opstilling fortsætter til næste kamp; ved salg eller pensionering bliver den pågældende plads ledig.
   - Kampmotoren beregner samme sandsynligheder i forhåndsvisning og ved kampstart. Formation, positioner og taktik låses ved kampstart, og resultatet gemmes og afsløres løbende. Ved en efterfølgende pokalkamp kan manageren vælge en ny opstilling; derefter låses den igen. Gamle saves har 4-4-2 som udgangspunkt, uden at gamle kampresultater ændres.
   - Før, under og efter kampen samt i historikken vises hjemmeholdet til venstre og udeholdet til højre. Efter kampen vises alle rundens resultater og klubbens placering, point og målforskel; de øvrige resultater afsløres først efter afsluttet kamp.
4. Få kampens fanpåvirkning registreret og bogfør derefter billetindtægter fra liga- og pokalhjemmekampe, pokalpræmier, sponsor- og medieindtægter, løn, drift, renter og afdrag ved ugefremskridt
5. Brug Økonomi-fanen til at følge pengestrøm, transaktioner, gæld, egenkapital og bestyrelsens vurdering
6. Udvid stadion, når budgettet tillader det

Økonomimodellen bruger fortsat `budget` som kassebeholdning og beregner egenkapital som:

```text
budget + samlet trupværdi + stadionets bogførte værdi - gæld
```

Ved hver uge bogføres:

- ligabilletsalg kun ved ligahjemmekampe ud fra `min(fans, stadionkapacitet) * 150`
- ugentlige medie- og TV-indtægter (Superliga 90.000, 1. division 75.000, 2. division 60.000, 3. division 45.000 kr.)
- deterministisk sponsorindtægt baseret på klubniveau, fans, fan mood og kampresultat
- ugentlige lønninger ud fra truppens spillerlønninger; cheftrænerens løn vises og bogføres separat
- sportsfaciliteter: 3.000 kr. pr. niveau over 1 for træningsanlæg og 2.000 kr. pr. niveau over 1 for medicinsk anlæg (maks. 20.000 kr. pr. uge / 440.000 kr. pr. sæson). Grundniveau 1 indgår i almindelig drift. Vedligeholdelse bogføres separat fra opgraderinger, som ét samlet beløb med begge dele specificeret, én gang pr. uge ud fra niveauerne ved afregning; også ved negativ kasse. Eksisterende saves bevarer niveauer, kasse og tidligere transaktioner; tillægget starter ved næste ikke-afregnede uge. Anskaffelsespriser, sportslige effekter og spillerudvikling er uændret.
- klub-/stadiondrift og renter på gæld (fast nominel sæsonrente 20% fordelt over 22 uger, dvs. 20% / 22 pr. uge på restgælden før afdrag)
- afdrag på hvert aktivt lån: mindst 5% af lånets oprindelige hovedstol (oprundet til hele kroner og højst restgælden). Det svarer til højst 20 ugeafregninger pr. lån. Vælg et højere samlet ugentligt afdrag eller fuld indfrielse under Økonomi; indstillingen gemmes og anvendes ved næste ugeafregning. Ekstra afdrag efter alle minimumsbetalinger går til ældste lån først. Afdrag og renter føres som separate transaktioner.
- Samlet gældsramme: højst 50% af egenkapitalen i alle divisioner (afrundet ned til hele kroner, mindst 0). Der kan optages ét nyt lån pr. uge med valgfrit beløb fra 1 kr. til hele den ledige ramme. Lån ændrer kasse og gæld lige meget og kan derfor ikke i sig selv øge gældsrammen. Faldende egenkapital kan blokere nye lån, men tvinger ikke ekstra afdrag ud over den valgte plan.
- Ældre saves med gæld uden låneplan får den nuværende restgæld som amortiseringsgrundlag; ingen tidligere uger genafregnes. Minimumsbetaling = minimumsafdrag + ugens rente og er obligatorisk selv ved negativ kasse.
- Klubværdi er positiv kasse + trupværdi + stadionværdi. Egenkapital er kasse (inkl. evt. negativ kasse) + trupværdi + stadionværdi − gæld. Konkurs indtræder straks, når egenkapitalen er højst −50% af klubværdien, også ved indlæsning. Kriseuger er herefter kun en advarsel. Tidligere konkursramte saves forbliver afsluttet.
- Økonomi viser adskilt aktuel uges bogføringer, sidste afsluttede uge og estimat for næste ugeafregning. Prognosen genbruger afregningens beregninger og bruger kun kendt kampresultat, ikke gemte live-resultater. Stadion- og facilitetsvisninger viser økonomiske konsekvenser ved investering under uændrede forudsætninger.

Stadionudvidelser koster 2.500.000 kr. for 2.500 ekstra pladser. Kassen reduceres og stadionets bogførte værdi øges med det faktisk betalte beløb, så egenkapital og låneramme ikke stiger ved selve købet. Tidligere investeringer omvurderes ikke; hvis en ældre save mangler bogført stadionværdi, estimeres den ud fra klubbens oprindelige stadionværdi plus 500.000 kr. pr. tidligere udvidelse. Billetpris, driftsmodel og sponsorformel er uændret.

### Op- og nedrykning
- Efter sidste afregnede runde rykker de to øverste klubber i 1., 2. og 3. division op, mens de to nederste i Superligaen, 1. og 2. division rykker ned. Superligaen er øverste niveau og 3. division nederste. Alle skift gennemføres samtidigt ud fra den afsluttede sæsons tabel (point, målforskel, scorede mål og til sidst navn).
- De øvrige tre divisioner simuleres ved årsskiftet med kampmotorens eksisterende AI-ratingmodel og faste sæson-/kampspecifikke tilfældighedsfrø. Kun managerens egen divisions kampe gemmes som kamp-for-kamp-historik. Manglende ældre AI-resultater i managerens egen division udfyldes ved sæsonafslutningen; managerens egne 22 kampe skal være registreret.
- Alle 48 klubber bevares, præcis 12 i hver division. Næste sæson får en ny dobbelt round-robin-plan med 22 kampe (11 hjemme, 11 ude). Divisionstilhørsforhold og resultat af sæsonskift gemmes med spillet. Tabel viser op-/nedrykningspladser og tidligere sæsoners faktiske division og resultat.
- Kasse, gæld/afdragsplan, spillertrup, træner, fans, stadion og faciliteter følger klubben. Sponsorindtægt og drift følger den nye divisions eksisterende profil fra næste uge/sæson; stadionets bogførte værdi ændres ikke automatisk ved divisionsskift. Der gives ingen ny startkapital, oprykningsbonus eller gældseftergivelse. Ugens sidste afregning bruger altid den gamle division.
- Ældre saves starter med den hidtidige divisionsfordeling og bevarer historiske sæsoner; der gennemføres ingen retroaktive op-/nedrykninger. Genstart af en klub starter en ny karriere i dens oprindelige række.

### Spillerudvikling og aldring
- Spillerens færdigheder udvikles ved hver afsluttet og bogført kampuge, baseret på alderen ved kampstart. Godkendte grundsatser i ASI-/færdighedspoint pr. 22 uger: 16–20 år +2,5; 21–24 +1,5; 25–27 +0,75; 28–32 +0,25; 33–35 −1; 36–38 −2; 39+ −3.
- Positiv udvikling ganges med 1,0/1,1/1,2/1,3/1,4 for træningsniveau 1–5 og med 1 for spillende startere (højst 11), 0,6 for reserver i kampens klubtrup og 0 for spillere udenfor. Aldersbetinget tilbagegang gælder uanset spilletid og anlæg. Cheftrænerens kampboost er uændret og indgår ikke som træningsbonus.
- Kampens trup-ID'er, aktive ID'er og træningsniveau gemmes ved kampstart. Udvikling sker én gang, efter ugens økonomiske afregning; omrokering, salg/køb og genindlæsning ændrer ikke kampens snapshot. Den fraktionelle udvikling gemmes med spilleren som heltalsdelpoint (22.000 = ét færdighedspoint), også ved transfer og sæsonskift.
- Hvert opnået helt point ændrer de 14 færdigheder med +1/−1 inden for 1–100; ASI beregnes derefter igen. Værdi justeres proportionalt med den eksisterende værdimodel, så en spillers tidligere prisniveau bevares, og aftalt løn er uændret. Værdiændringen er ikke en indtægt/udgift, men indgår i efterfølgende egenkapital/solvens. En konkurs ved afregning kan ikke ophæves af efterfølgende træningsværdi.
- Fra 33 år korrigeres den hidtidige markedsværdimodel med restkarrierefaktoren `max(0, min(1, (40 − alder) / 8))`: 33–39 år = 87,5 / 75 / 62,5 / 50 / 37,5 / 25 / 12,5%, 40 år = 0% (pension). Til og med 32 år er prisberegningen uændret. Faktoren multipliceres med den hidtidige afrundede markedsværdi og afrundes til hele kroner. Lønformlen, færdigheder og træning ændres ikke; nye spilleres løn afspejler den nye værdi som før. Gemte spillerpriser, udbudspriser og aftalte lønninger ændres ikke ved indlæsning. Ved efterfølgende udvikling eller aldring anvendes den nye models relative værdiændring på den gemte værdi. Ingen historiske posteringer ændres.
- Efter den sidste afregnede runde bliver alle spillere i den gemte trup og på transfermarkedet ét år ældre og værdiansættes tilsvarende. Spillere udenfor kamptruppen opnår ikke positiv træning i klubben, men følger stadig aldersbetinget tilbagegang. Øvrige AI-klubbers faste roster-skabeloner og basisrating bruges fortsat til den forenklede modstandersimulation; ikke en komplet simulering af AI-spillerkarrierer.
- Truppen viser sæsonens ASI-ændring, og spillerdetaljerne viser aldersprofil, delpoint og sidste sæsons ændring. Ældre saves fortsætter fra deres registrerede alder, uden retroaktiv vækst, og en allerede registreret kamp uden snapshot giver ikke retrospektiv træning. Pensionering ved 40 år og fornyelse af spillerpuljen håndteres ved ungdomsakademiets generationsskifte (se nedenfor).

### Formation og taktisk kampbalance

- Formationen ændrer den konkrete fordeling af pladser og vægtningen af spillestil. Primære roller er fuldt egnede; sekundære roller, andre roller i samme kæde, spillere ude af position og ubesatte pladser kan give et ratingfradrag.
- Formationens separate ratingeffekt er begrænset til −12 til +2 ratingpoint, heraf højst ±2 fra formationens sportslige profil, resten er positions-/vakancefradrag. Profilen afhænger af holdets kædestyrker og den neutrale ratingforskel til modstanderen; en formation giver ikke et automatisk plus. 4-4-2 har ingen indbygget offensiv eller defensiv vægtning. Med fuld naturlig besætning, normal mentalitet og varieret spillestil er det det præcise taktiske nulpunkt (0 ekstra ratingpoint og uændret kampens risikoprofil). Fejlplaceringer, ledige pladser eller et aktivt valg af specialistspillestil kan ændre effekten, også i 4-4-2. Mentalitetens angreb/forsvarsvægtning og spillestilens eksisterende maksimum på ±4 ratingpoint bevares; cheftræner- og facilitetsbonusser ændres ikke. Historiske kampdata registrerer den valgte formation og besætning fra denne version.
- AI-modstanderne har fortsat ratingbaseret modstandsstyrke, ikke selvstændige formationer. Koefficienterne er spilbalanceparametre, som kan finjusteres efter længere spiltest.

### Cheftræner
- Ansæt, udskift eller afskedig én cheftræner under Klub → Træner. Niveau 1–5 stjerner giver henholdsvis 2, 4, 6, 8 og 10% af den neutrale kampstyrke for den aktive startopstilling (højst 11 spillere) i ekstra ratingpoint til kampmotoren. Ingen træner = ingen bonus. Bonus ændrer ikke færdigheder, ASI, værdi eller reserver; hjemmebanefordel og faciliteter beregnes uafhængigt som før.
- Ugelønnen er 10.000 kr pr. stjerne. Ingen engangsgebyrer eller kontraktbinding; træneren forbliver ansat på tværs af uger og sæsoner. Træneren kan ændres før kampstart og er låst indtil ugeafregning for at undgå gratis kampboost. Økonomiprognose og bestyrelsens lønandel omfatter trænerløn; den bogføres én gang pr. afsluttet uge, også ved negativ kasse. Eksisterende gemte spil starter uden træner, og restart nulstiller ansættelsen.

### Spilleridentitet og migrering af saves

Optælling før og efter identitetsrettelsen: **869 unikke spilbare spiller-ID'er** = 48 klubber × 18 spillere (864) + 5 transferfrø. Det er ikke en komplet database med 1.000 spillere. `STARTER_PLAYERS` har yderligere 18 separate prototype-ID'er uden for de spilbare ligaer (887 inklusive fallback). FC Københavns 18 eksisterende frø og deres genererede ID'er er bevaret; ingen trupdata er hentet eller tilføjet.

`getTeamSquad` er en deterministisk startskabelon, ikke et ekstra ejerskab. Den valgte klub bruger kun den gemte trup, også efter salg. `getCurrentTeamSquad` viser øvrige klubbers skabeloner uden spillere, som nu findes i den aktive trup eller på det gemte marked, så flyttede spillere ikke genopstår hos deres tidligere klub. Markedet viser kun tilgængelige spillere. State-laget afgør køb ud fra det aktuelle marked og budget (ikke UI-kopiens pris), og opdaterer ejerskab, budget og bogføring samlet; gentagne/forældede køb afvises uden betaling.

Ved indlæsning bliver kendte gamle kopier (`own_buy1`, `own_buy1_1_2_1` osv.) til deres oprindelige `buy1`-ID. Registerets nøgle bliver altid spillerens indre ID. Dubletter afgøres deterministisk: først en kanonisk indre ID med matchende nøgle, derefter andre kanoniske poster, derefter gamle kopier med matchende nøgle, og til sidst øvrige kopier. Ved lige prioritet vinder leksikografisk første kildenøgle; det er ikke en vurdering af nyeste eller bedste progression. Vinderens attributter bevares gennem den eksisterende feltvalidering; dubletternes progression sammenlægges ikke. Navne bruges aldrig til identitetsdeduplikering.

Gemte tal valideres som endelige værdier, så `NaN` og uendelighed ikke videreføres til beregninger. Økonomien gemmer en stigende transaktionstæller uafhængigt af de seneste 180 detaljerede posteringer og ugearkivet; ældre saves får tælleren migreret fra eksisterende ID'er.

På Android bruges Capacitor Preferences, som indlæses før spillet starter. Ældre browserbaserede saves bruges som fallback ved migrering; webversionen bruger fortsat localStorage. Gemning og nulstilling udføres i rækkefølge, og Android-cloudbackup er deaktiveret. PWA-builds får en indholdshash-versioneret cache med de aktuelle JS-/CSS-filer; navigation hentes fra netværket først med offline-fallback.

Den ejede trup har forrang over eventuelle markedskopier. Ældre saves uden marked får de fem oprindelige transfer-ID'er minus allerede ejede spillere; tidligere solgte poster kan ikke genskabes, da gamle saves ikke gemte dem. Nye salg bevarer spiller og progression på markedet med samme ID. Budget, sæson, gæld og historiske betalinger nulstilles ikke, og der gives ingen retroaktive refusioner. Migreringen er idempotent. Startopstillingen gemmes som unikke ejede spiller-ID’er; uidentificerede eller ikke-ejede ID’er fjernes ved indlæsning.

### Kampafvikling og ugeafslutning

Når en kamp startes, gemmes hele rundens simulerede resultater, den aktuelle sæson og uge samt starttidspunktet. Kampen fortsætter efter navigation og genindlæsning; det samme resultat og de samme øvrige ligakampe registreres ved slutfløjt. Ugeafslutningen vises ud fra den gemte kamphistorik, indtil ugens økonomi er bogført. Kun den aktuelle rundes kamp kan startes, og ugens økonomi bogføres højst én gang, før ugen øges med én. Sæsonen arkiveres først efter sidste afregnede runde. På web gemmes ændringer synkront ved handlingen; på Android bevares den ordnede Preferences-kø. Matchuret følger væguret (kampen fortsætter også i baggrunden). Ældre saves med allerede spillede kommende runder afregnes enkeltvis, når deres uge nås; tidligere bogføringer ændres ikke.

Kampresultater påvirker nu state sådan:

- **Sejr:** +50 fans, +5 mood og bedre sponsorindtægt i ugeafslutningen
- **Uafgjort:** +10 fans, +1 mood og stabil sponsorindtægt
- **Nederlag:** -20 fans, -5 mood og svagere sponsorindtægt
- **Transfers/stadion/lån:** bogføres som egne transaktioner, så saves fortsat bruger samme `budget`, men med mere gennemsigtig økonomi

## Kendte begrænsninger

- Der er endnu ingen lint-scripts; datatests (`src/data/*.test.ts`) køres med `npx tsx --test src/data/*.test.ts`
- Klubrækkerne er baseret på aktuelle/relevante DBU-/Divisionsforeningen-referencer, men `baseRating` og spillerdata er stadig spilbalancerede prototypeværdier
- Klubspecifikke spillerfrø er implementeret, men kun et udsnit er verificeret mod eksterne trupkilder; resterende hold bruger tydelige `[fallback]`-navne pr. klub
- De øvrige divisioners kampe simuleres ved sæsonafslutningen; deres fulde tabeller og kamphistorik vises ikke løbende.
- Facilities i stadionvisningen er stadig præsentationsfelter og ikke gameplay-systemer

## Teknologi

- React 18
- TypeScript 5
- Vite
- Tailwind CSS

## Krav

- Node.js `^20.19.0 || >=22.12.0`
- npm 10+

## Installation

```bash
npm install
```

## Udvikling

```bash
npm run dev
```

Alias:

```bash
npm start
```

## Build

```bash
npm run build
```

## Browser + Android

Browser:

```bash
npm run dev
```

Android build/sync:

```bash
npm run build:mobile
```

Åbn Android-projektet i Android Studio:

```bash
npm run mobile:android
```

Når webkoden ændres, skal Android-projektet synkroniseres igen med `npm run mobile:sync` eller `npm run build:mobile`.

Byg lokal debug-APK:

```bash
npm run mobile:apk
```

Byg release-APK:

```bash
npm run mobile:apk:release
```

Byg release App Bundle (AAB):

```bash
npm run mobile:bundle
```

Bemærk: `mobile:apk:release` og `mobile:bundle` er klar til rigtig release-signering, men du skal først konfigurere en keystore.

1. Kopiér eksempel-filen:

```bash
cp android/keystore.properties.example android/keystore.properties
```

2. Udfyld din egen release-keystore i `android/keystore.properties`

Alternativt kan du sætte disse miljøvariabler i stedet:

- `DKMANAGER25_STORE_FILE`
- `DKMANAGER25_STORE_PASSWORD`
- `DKMANAGER25_KEY_ALIAS`
- `DKMANAGER25_KEY_PASSWORD`

Når signing er sat op, vil release-builds automatisk bruge den. Selve Play Store-udgivelsen kræver stadig endelig signering/keystore-håndtering og gennemgang i Android Studio eller CI.

Første Android-build kræver også adgang til Gradle/Google Maven for at hente Android build-afhængigheder, hvis de ikke allerede findes lokalt i cachen.

Android-builds kræver Node.js `>=22.12.0` (`@capacitor/cli` 8 kræver Node 22+), JDK 21 (den genererede `android/app/capacitor.build.gradle` sætter Java 21) samt Android SDK `platforms;android-36` og `build-tools;36.0.0`.

### Android CI (GitHub Actions)

`.github/workflows/android-debug-apk.yml` kører på push/pull request mod `main` og manuelt via `workflow_dispatch` (Actions → "Build Android Debug APK" → "Run workflow"). Workflowet:

- bruger det forudinstallerede Android SDK på `ubuntu-24.04`-runneren (ikke `android-actions/setup-android`) og installerer/verificerer de nødvendige SDK-pakker eksplicit med `sdkmanager --sdk_root`
- kører `npm ci`, `npx --no-install tsc --noEmit`, `npm run build:mobile` og `./gradlew assembleDebug testDebugUnitTest lintDebug` med Node 22 og Temurin JDK 21
- uploader `android-reports` (lint-/testrapporter, 7 dage) og ved succes `android-debug-apk` (`app-debug.apk`, 14 dage)

Bemærk: GitHub opdaterer stadig de hostede runner-images, så buildet er ikke fuldt hermetisk. Instrumenterede tests (`androidTest`) køres ikke i CI, da de kræver emulator/enhed.

Android-wrapperen bruger nu en mere app-venlig opsætning med:

- native statuslinje i appens farver
- Android-tilbageknap, der går tilbage mellem faner før appen lukkes
- native persistence-spejling via Capacitor Preferences
- splash screen baseret på appens farver og launcher-ikon
- justeret layout til smallere mobilskærme

## Preview af produktionsbuild

```bash
npm run preview
```

## Manuelt verificeret i stabiliseringsrunden

- `npm install`
- `npx tsc --noEmit`
- `npm run build`
- `npm run build:mobile`
- `npm run mobile:apk`
- `npm run mobile:apk:release` er klargjort, men kræver lokal adgang til Android/Google build-afhængigheder og release-keystore
- stabil kampgenerering og build for 12-holds divisioner blev kontrolleret via TypeScript/build-verifikation
- dev-server svarede korrekt på `/`, `/manifest.webmanifest`, `/sw.js` og `/icon.svg`
- Android CLI-build blev forberedt, men fuld `assembleDebug` i denne sandbox blev stoppet af netværksadgang til `dl.google.com`

## Klubbaser og prototypedata

- Divisionerne er nu modelleret som `Superliga`, `1. division`, `2. division` og `3. division`
- Hver division har 12 klubber og et komplet hjemme/ude-program, så hvert hold spiller 22 ligakampe pr. sæson
- Når alle 22 kampe er spillet, arkiveres sæsonen: kampene bevares, og sluttabellen gemmes i `seasonHistory`, så tidligere sæsoner kan ses under **Kampe** (Kamp Historie) og **Tabel**
- Ældre saves uden `seasonHistory` får automatisk genopbygget arkivet for de afsluttede sæsoner, der stadig findes kampe for
- Nye spil starter med en tom trup og divisionens startbudget (15/12/10,5/9,5 mio. kr.); klubbens spillerpulje og øvrige transfermarkedsspillere kan købes, med højst 20 spillere i truppen
- Kampe kan først spilles, når mindst 8 spillere er købt ind
- Eksisterende saves med `selectedTeam` og `players` migreres automatisk til `selectedClub` og `squad` uden at nulstille økonomi eller sæson. Manglende spillerdata udfyldes med klubbens starttrup; en gemt tom trup bevares. Nye saves bruger kun de nye felter, og `leagueMatches` normaliseres fortsat.

### Kilder til klubvalg

- DBU / Divisionsforeningen blev brugt som primære referencepunkter for divisionsstrukturen
- Officielle/nær-officielle oversigter over 2026/27-felterne blev krydstjekket via søgninger mod Superliga, worldfootball.net, 2-division.dk og 3-division.dk, da direkte fetch mod DBU-domænet var blokeret i denne sandbox
- Klubberne er placeret i divisioner efter disse aktuelle/relevante kilder, mens ratings fortsat er gameplay-balancerede prototyper

### Kilder til spillertrupper (snapshot: 2026-09-19)

- Primære referencesider: Transfermarkt 2026/27-holdtrupper (bruges for seedede klubber i `src/data/players.ts`)
- Verificerede klubspecifikke navne i kode: `fckoebenhavn`, `broendby`, `midtjylland`
- Øvrige klubber i `LEAGUES` bruger deterministiske, klubbundne fallback-navne markeret med `[fallback]`, så ingen trup får spillere fra andre klubber

## Repository-struktur

- `src/App.tsx` – hovednavigation mellem visninger
- `src/context/GameContext.tsx` – delt game state, persistence og økonomiopdateringer
- `src/data/leagues.ts` – 4x12 ligadata, kampprogram, simulering og stillingsberegning
- `src/data/players.ts` – deterministiske holdspecifikke trupper, spillerattributter og normalisering af gamle saves
- `src/components/` – UI for holdvalg, trup, transfermarked, kampe og stadion
- `public/manifest.webmanifest` og `public/sw.js` – minimal PWA-understøttelse
- `android/` og `capacitor.config.ts` – Android-wrapper for mobil-app

### Manageransættelse (maks. 20 sæsoner)

Ved klubvalg indledes en ansættelse på op til 20 sæsoner (440 ligakampe ved 22 runder pr. sæson). Konkurs afslutter ansættelsen tidligere. Den 20. sæson afsluttes først efter sidste kamp, ugens løn, renter og afdrag samt sæsonens udvikling og arkivering. Der åbnes ikke en 21. sæson. Slutopgørelsen viser registrerede kampe, mesterskaber, optjente oprykninger og klubbens økonomi. Ældre gemte spil efter sæson 20 afsluttes ved indlæsning uden at slette deres registrerede historik. Manageren kan starte en ny ansættelse efter bekræftelse; den erstatter den afsluttede karriere. Reglen indfører ikke fyring eller andre nye kontraktbrud.

### Taktik (punkt 3)

To uafhængige kampvalg: defensiv/normal/offensiv mentalitet og varieret/fløjangreb/angreb fra midten/presspil/kontraangreb. Normal + varieret er standard, også i gamle saves, og bevarer kampmotorens hidtidige sandsynligheder. Taktikken gemmes, låses ved kampstart til ugeafregning og arkiveres med kampresultatet; tidligere kampe uden taktiske data vises uden efterkonstruerede valg. Ingen ekstra økonomiske poster eller permanent ASI-boost. Den nuværende 4-4-2 er bevaret, men startpladserne har nu tydelige labels for begge backs, centrale forsvarere, fløje, centrale midtbanespillere og angribere. Automatisk valg placerer primære/sekundære specialister bedst muligt; manuelt gemte opstillinger flyttes ikke. Fra 6C anvender alle formationer samme anbefalingsmetode med udgangspunkt i faktiske positioner, kampprioritet og rollespecifikke færdigheder.

Spillestilen bidrager med højst ±4 ratingpoint. Kun valgte startpladser tæller, og hver stil vægter spillerens relevante færdigheder efter den plads, han er valgt på. Fløje og backs har høj vægt ved fløjangreb, central midtbane og angribere ved centralangreb, flere kæder ved presspil samt især hurtige fløje/angribere ved kontraangreb. Der sammenlignes med spillerens eget gennemsnit på de fire specialstiles relevante færdigheder i samme plads; dermed tildeles høj ASI ikke endnu en generel bonus. Presspil får op til ét ratingpoint ved ratingmæssig overlegenhed og tilsvarende fradrag som underdog; kontraangreb omvendt. Tomme pladser og målmanden giver ingen ekstra outfield-stilbonus.

Mentaliteten overfører op til 6 procentpoint mellem uafgjort og sejr/nederlag, begrænset af tilgængelig sandsynlighedsmasse. Fordelingen er `clamp(0,5 + relativ kamp-rating/80 + clamp((angreb − forsvar)/100, −0,15, 0,15), 0,15, 0,85)` til sejr, resten til nederlag. Offensiv mindsker uafgjort og øger sejr/nederlag; defensiv omvendt. En favorit kan derfor med fordel tage risikoen, mens en underdog kan øge forventede point med defensiv. Det er ikke en garanti for enkelte kampe. Trænerbonus, faciliteter, spillerudvikling, økonomi og AI-klubbers hidtidige kampmotor er bevaret. Kampopsætningen viser samme beregnede sandsynligheder og stilbonus som simulatoren, og kampens låste taktiske valg vises live og efter kampen. Taktikken ændrer i denne version kampresultatsandsynlighederne, men ikke selve kampformatet, formationen eller detaljeret taktisk hændelsesgenerator.

### Justerbar kamphastighed

Normalhastighed ×1 bruger 1 sekund pr. simuleret minut; ×0,5 halverer afspilningshastigheden (2 sekunder/minut), og ×5 bruger 0,2 sekunder/minut. Eksempel for 90+15 simulerede minutter: ca. 3:30, 1:45 og 0:21 plus ét afsluttende slutfløjt-tick. Hastigheden kan skiftes før og under kampen; valget bevares til næste kamp og ved genindlæsning. Ved et skift gemmes det allerede afspillede antal simulerede millisekunder inkl. brøkdele sammen med et nyt tidsanker. Kamptidslinje og afregningen bruger samme ur, også ved navigation eller genindlæsning. Kampens simulerede resultater, taktik og øvrige rundedata beregnes kun én gang ved kampstart og ændres ikke af hastighedsvalget. Ældre igangværende kampe uden urdata bevarer deres 250 ms-takt (×4), indtil en ny hastighed vælges; nye kampe bruger ×1 som udgangspunkt. Der er fortsat ingen taktiske ændringer midt i kampen.

### Ungdomsakademi og generationsskifte (punkt 4)

Akademiet er frivilligt (niveau 0 = pause; ingen driftsudgift). Niveau 1–5 henholdsvis 10.000/15.000/25.000/35.000/50.000 kr. pr. afregnet uge, 1/1/2/2/3 talenter pr. 22 betalte uger og start-ASI 40–45/43–48/46–51/49–54/52–57. Talenter er 16–18 år ved ankomst, identiteter og færdigheder genereres deterministisk ud fra klub og optagsuge og kan ikke genrulles ved genindlæsning. Niveau 0 og gamle gemte spil har ingen akademiudgift. Niveauer kan skiftes inden kampstart uden særskilt anlægsbetaling; niveauet for optaget er gennemsnittet af de 22 faktisk betalte niveauer afrundet ned. En pause bevarer allerede betalt fremdrift, men skaber ingen gratis talentudvikling. Ungdomsakademi er særskilt post i økonomiprognose og faktisk ugeafregning og påvirker likviditet, bestyrelsens status og solvens på samme måde som anden drift.

Talenter er tilgængelige i 22 spilleuger efter optagelsen, hvorefter usignerede talenter forlader akademiet. De tæller ikke med i seniortruppens værdi eller lønbudget inden optagelse. Optagelse i seniortruppen er frivillig og uden transferbetaling, kræver plads i truppen (maks. 20), indebærer normal løn og spærrer salg/listning de første 22 afregnede uger fra optagelsen. Både valg af talent, frigivelse og niveau låses fra kampstart til afregning. Derefter bruger talenter samme spillerudviklingsmodel som øvrige spillere.

Efter sæsonens sidste løn og øvrige afregning, samt den eksisterende spillerudvikling/aldring, pensioneres alle gemte senior- og markedsspillere, som er fyldt 40 år. Hvert pensioneret individ erstattes med én ny 16–20-årig fiktiv spiller med samme hovedrolle og ASI 43–62 på det åbne marked, ikke i seniortruppen. Identiteter er stabile og unikke, og manageren adviseres om pensionering. Gamle saves, der allerede har spillere over 40 år, fortsætter frem til næste ordinære sæsonafslutning uden retroaktiv pensionering. AI-klubbernes uændrede statiske ratings består, og spillerpuljen fornyes ikke efter ansættelsens sidste sæson eller konkurs.

Startbudgetterne og indtægtsmodellen justeres i punkt 6A.1–6A.2. Løn-, sponsor- og lånemodellerne bevares indtil en særskilt godkendelse. Forslag til punkt 6: 6A økonomisk balance, 6B sportslig balance, 6C langsigtet 20-sæsoners balance og 6D teknisk kvalitet/brugeroplevelse.

### Pokalturnering og straffespil (udvidelse 5)

- 48 klubber, 47 knockoutkampe, 6 runder i uge 3, 6, 9, 12, 16 og 20. De 16 højest rangerede klubber træder ind i anden runde: første sæson efter division og klubrating, efterfølgende sæsoner efter de afsluttede ligaplaceringer.
- Managerens ligakamp spilles først. Pokalkampen spilles derefter med samme kampmotor, aktive spillere, cheftrænerboost, faciliteter, taktik og hastighed. Taktikken kan ændres mellem kampene; økonomi og spillerudvikling afregnes fortsat kun én gang pr. uge.
- Ved uafgjort afsluttes den ordinære kamp og et separat interaktivt straffespil åbnes. Vælg et af syv felter i målet, skiftevis som skytte og målmand. Fem spark pr. hold, tidlig afgørelse eller sudden death efter lige mange spark. Sandsynligheden for scoring er 25 % ved samme felt og 87 % ellers (ca. 78 % ved tilfældigt feltvalg). Begge hold bruger samme model. Spillet gemmer hvert valg og kan fortsættes efter genindlæsning.
- Pokalresultater, mesteren og titlerne gemmes særskilt fra ligaen. AI-klubbernes kampe simuleres også efter managerens eliminering. Pokalindtægter afregnes som beskrevet i punkt 6A.5; der er ingen ekstra træningsafregning eller ændring i fans.
- Ved opgradering midt i en gammel sæson uden pokalhistorik starter pokalen fra næste sæson. Nye karrierer deltager fra første sæson.

### Punkt 6A.1–6A.2: Startbudget og ligaindtægter

Nye karrierer får 15 / 12 / 10,5 / 9,5 mio. kr. i startbudget. Gamle saves beholder deres faktiske kasse og transaktioner. Førstkommende uafregnede uge anvender den nye model: billetindtægt kun ved ligahjemmekamp, sponsor uændret, fast ugentlig medieindtægt på 90.000 / 75.000 / 60.000 / 45.000 kr. efter den aktuelle division. Løn, drift, renter, afdrag og spillerudvikling bogføres kun én gang pr. uge, også i pokaluger. Bestyrelsens driftsvurdering og stadionets tilbagebetalingstid beregnes på en gennemsnitlig uge med 50 % ligahjemmekampe; næste uges faktiske kasseprognose bruger den konkrete kamp.

### 6A.5 – Pokaløkonomi

Ved den ordinære ugeafregning tilføjes billetindtægt for en afsluttet pokalhjemmekamp (150 kr. × min(fans, stadionkapacitet)) og en præmie for en faktisk vundet kamp: 50.000 / 100.000 / 150.000 / 250.000 / 400.000 / 750.000 kr. i runde 1–6. Finaletaberen får 250.000 kr. Ingen præmie for en oversprunget runde eller tidligere afregnet uge. En uafgjort kamp kvalificerer først efter afgjort straffesparkskonkurrence. Samlet teoretisk præmiepulje: 6,4 mio. kr. for 48 klubber; kun den styrede klubs indtægter bogføres. Pokalposterne er adskilt fra ligabilletsalg, indgår i kasseprognosen efter kampens afslutning, men ikke i gennemsnitlig ugentlig drift, ligatilskuertal eller stadionets tilbagebetalingstid. Der afregnes ikke ekstra løn, træning, renter eller afdrag.

### 6A.6 – Økonomisk stresstest og regnskabsarkiv

Ugearkivet gemmer beløb pr. kategori og retning uden at duplikere de seneste 180 detaljerede posteringer. Sæsonvisningen omfatter både arkivet og de detaljerede bilag, og tidligere sæsoner kan vælges. Klubvisningens ligatilskuertal bruger tilsvarende det fulde bevarede regnskab. Afsluttede karrierer og konkurs viser også sæsonregnskaberne. Ældre saves med allerede slettede poster får en tydelig markering; historiske beløb, kasse, gæld og regler ændres ikke. Et stort save pakkes tabsfrit med en ordbog over gentagne nøgler og tekstværdier. Små saves bevarer almindelig JSON, og tidligere JSON-saves indlæses fortsat.

**Reproducerbar stresstest:** `npx --yes tsx scripts/economy-stress.ts` (eventuelt divisionsindeks 0–3 og strategi `cautious`, `balanced` eller `aggressive`). Scenarier bruger en klub pr. division, de reelle startbudgetter, køb, lån, kampmotor, oprykning/nedrykning, ungdom, aldring, faciliteter og ugeafregning. Der spilles med deterministiske tilfældighedsfrø og automatisk afgjorte pokalstraffe. Det er scenarier med simple automatiserede valg, ikke en repræsentativ Monte Carlo-undersøgelse eller en test af interaktiv navigation. Der tilføres ikke testpenge. Den økonomiske stresstest før aktivering af save-komprimering gav 12/12 afsluttede karrierer, 5.280 betalte uger og 37.852 bogførte poster med afstemt kasse; ingen konkurser i de valgte scenarier. Gæld, renter og negative kasseuger er reelle modelresultater.

| Klub | Strategi | Slutkasse (mio. kr.) | Laveste kasse (mio. kr.) | Maks. gæld (mio. kr.) | Negative kasseuger |
|---|---|---:|---:|---:|---:|
| FC København | cautious | 159.73 | 8.41 | 0.00 | 0 |
| FC København | balanced | 114.73 | 3.19 | 0.00 | 0 |
| FC København | aggressive | 87.43 | -19.41 | 49.21 | 217 |
| AaB | cautious | 165.91 | 5.35 | 0.00 | 0 |
| AaB | balanced | 159.21 | 2.16 | 0.00 | 0 |
| AaB | aggressive | 7.93 | -15.60 | 11.00 | 369 |
| Næstved BK | cautious | 184.24 | 3.85 | 0.00 | 0 |
| Næstved BK | balanced | 142.08 | 2.09 | 0.00 | 0 |
| Næstved BK | aggressive | 3.34 | -13.03 | 7.19 | 352 |
| FC Helsingør | cautious | 182.26 | 3.38 | 0.00 | 0 |
| FC Helsingør | balanced | 156.00 | 1.60 | 0.00 | 0 |
| FC Helsingør | aggressive | 65.22 | -10.78 | 37.13 | 252 |

Obs.: forsigtig/balanceret drift opbyggede store reserver; aggressiv drift gav større sejrsandel, men 1.190 negative kasseuger og store lån. Stresstesten ændrer ikke godkendte økonomiske parametre. Eventuelle nye balancetiltag skal godkendes særskilt.

**Kontrol efter save-komprimering:** de to største oprindelige saves blev genkørt med et simuleret 5 MiB UTF-16-lagerbudget. Begge karrierer gennemførte alle 440 uger med identiske økonomiske og sportslige slutresultater samt genindlæsning pr. sæson.

| Scenarie | Oprindelig maks. UTF-16 (byte) | Komprimeret maks. UTF-16 (byte) |
|---|---:|---:|
| FC Helsingør / balanced | 7465072 | 3635798 |
| FC København / aggressive | 7649578 | 3561358 |

Det målte lagerbudget er en konservativ simulering, ikke en fysisk mobil- eller browserkvotetest.

### 6C – Langsigtet spilbalance og neutralt referencepunkt

**4-4-2 er referencen:** formationsvægtene for forsvar, midtbane og angreb er (0, 0, 0), og normal mentalitet ændrer ikke kampens risikoprofil. Med naturlig besætning og varieret spillestil er formationens og spillestilens ekstra rating begge præcis 0. En bevidst valgt specialistspillestil (bl.a. kontraangreb) kan stadig have en situationsafhængig effekt; forkert besatte eller ubesatte pladser kan give fradrag. Ingen sportslige, økonomiske eller udviklingsmæssige koefficienter ændres i 6C.

**Ensartet anbefaling:** den gamle 4-4-2-anbefaling valgte først efter en fast fordeling af spillerpositioner og ASI, mens andre formationer søgte direkte efter positionsmatch, kampprioritet og rollespecifikke færdigheder. Alle seks bruger nu samme sidstnævnte metode. Valgte spillere, gemte formationer, spillestile og historiske resultater flyttes eller ændres ikke ved indlæsning. Ved et aktivt formationsskift omplaceres stadig kun de spillere, manageren allerede havde udtaget.

Reproducerbar audit: `npx --yes tsx scripts/formation-audit.ts`. Det er 48 originale klubtrupper × 2 spillesteder × 3 modstanderratings (40, 65, 90), normal mentalitet, bedste tilladte spillestil pr. formation. Samme spillerpulje og øvrige kampregler i begge varianter. Den ensartede 4-4-2-anbefaling havde større forventet pointudbytte i 242 af 288 opsætninger, mindre i 6 og samme i 40. Gennemsnitlig forskel +0,01115 forventet ligapoint pr. kamp (ca. +0,25 over 22 kampe ved tilsvarende betingelser). 4-4-2 var bedst eller delte bedste plads i vægtet optælling i 52 opsætninger mod 7 før. Ude-af-position-pladser: 0 mod 2 af 528. Tallene er modelberegninger, ikke observerede sejre eller et løfte om point.

**Karrierescenarier:** tredje argument til stresstesten aktiverer spillets reelle kampstart, fuldtidsafslutning via kampuret og straffesparksvalg. De tre strategier investerer henholdsvis forsigtigt (11 spillere, ingen træner/akademi/lån), balanceret (mål 13 spillere, træner/akademi/faciliteter niveau 2, ingen lån), aggressivt (mål 18 spillere, niveau 5, lån). Mål er ikke garanteret: kontantbeholdningen begrænser køb. Hver strategi undersøger alle seks formationer og fem spillestile for de aktuelle spillere/modstandere, vælger det bedste forventede pointudbytte blandt strategiens tilladte formationer og anvender sin risikoprofil (defensiv, normal eller offensiv). Det er automatiserede valg, ikke optimalt managerarbejde; især gælder den defensive mentalitet forsigtige karrierer, og der afprøves ikke realistisk menneskelig forhandling, skader eller manuelt skift under kampen. Strategierne er derfor samlede politikker, ikke en isoleret måling af trænerens, mentalitetens eller akademiets kausale effekt.

F.eks. (kør sekventielt eller med beskeden parallelitet; der blev ikke tilført testpenge):
- `npx --yes tsx scripts/economy-stress.ts 0 cautious A 20 legacy442` – reference med den hidtidige 4-4-2-anbefaling.
- `npx --yes tsx scripts/economy-stress.ts 0 balanced B 20 legacy442` – ekstra frø for samme balancerede strategi.
- `npx --yes tsx scripts/economy-stress.ts 0 balanced A 20` – ny ensartet anbefaling, samme seed.
- `npx --yes tsx scripts/economy-stress.ts 3 balanced smoke 1` – én sæson til hurtig kontrol (ingen fuld karriere).

Divisionsindeks 0–3. Hver uge kontrolleres forventet og faktisk afregning, lånegældens bevægelse, præcis én ugeafregning og regnskabsposternes antal. Hvert sæsonsskifte kontrolleres 48 unikke klubber i fire divisioner, 22 ligakampe for manageren, 47 pokalkampe i sæsonen, arkiv, kasseafstemning samt gemte resultater. Hvert år genindlæses en igangværende kamp; alle saves prøves mod et simuleret 5 MiB UTF-16-lagerbudget. Maksimum i resultattabellen er det største observerede afregnede save, mens lagergrænsen kontrolleres ved alle skrivninger. Dette erstatter ikke fysisk enheds-/brugergrænsefladetest.

**Resultat:** 20/20 afsluttede 20-sæsoners forløb, 8.800 afregnede liga-/spilleuger, 891 faktisk spillede pokalkampe for manageren, 219 straffesparkskonkurrencer med 2.433 valg og 400 kontroller af et igangværende save. 64.777 regnskabsposteringer blev afstemt. 163 akademisigninger og 399 pensionerede trupspillere observeret. Ingen af de afsluttede scenarier endte i konkurs eller blokering; største observerede afregnede save: 3.721.412 byte (3,55 MiB UTF-16), mindre end den simulerede 5 MiB-grænse. Tre oprindelige parallelle processer blev afbrudt af værtsmiljøets hukommelsesgrænse og genkørt med succes; ingen delvise kørsler indgår i optællingen.

**Reference A (12 karrierer, før ensartet 4-4-2-anbefaling):**

| Strategi | Sejrsandel | Gennemsnitlig slutkasse (mio. kr.) | Negative kasseuger | Superligatitler | Pokaltitler | Registrerede op- / nedrykninger |
|---|---:|---:|---:|---:|---:|---:|
| cautious | 38,2 % | 168,79 | 0 | 4 | 4 | 12 / 8 |
| balanced | 42,7 % | 145,21 | 0 | 2 | 4 | 13 / 10 |
| aggressive | 52,3 % | 57,33 | 1.100 | 31 | 9 | 8 / 2 |

**Frøfølsomhed (balanceret reference A vs. B, fire karrierer pr. frø):** 42,7 % mod 41,6 % sejre; gennemsnitlig slutkasse 145,21 mod 143,76 mio. kr. Det er kun to frø for samme fire klubber; ikke et repræsentativt estimat for alle klubber/spillere.

**Kontrolleret genkørsel (fire balancerede karrierer på frø A før → efter):**

| Klub | 4-4-2-valg (liga + pokal) | Sejr–uafgjort–nederlag (liga) | Slutkasse (mio. kr.) |
|---|---:|---:|---:|
| FC København | 0 → 34 | 185–99–156 → 185–99–156 | 132,82 → 132,82 |
| AaB | 0 → 0 | 193–104–143 → 193–104–143 | 157,28 → 157,28 |
| Næstved BK | 66 → 102 | 187–84–169 → 187–84–169 | 149,28 → 149,28 |
| FC Helsingør | 24 → 9 | 187–123–130 → 179–125–136 | 141,47 → 151,16 |

Alle seks formationer blev faktisk valgt i de 9.691 managerkampe på tværs af hele testen (liga + pokal). Kontraangreb blev valgt 607 gange. Angreb fra fløjene blev valgt 7.298 gange (75,3 %), hvilket fortjener opmærksomhed ved fremtidig taktikvalidering: de automatiserede strategier vælger den højeste beregnede pointforventning, og udvalgte klubtrupper/udgangspunkter er ikke repræsentative for alle spilsituationer. Varieret spil er et neutralt referencevalg, ikke en forventet vinder af enhver pointoptimering; det blev ikke valgt af disse politikker. Der kalibreres derfor ikke vilkårligt en stil ned på baggrund af denne optælling alene.

Den forsigtige strategi prioriterede likviditet, mens den aggressive prioriterede sportsligt udbytte på bekostning af likviditet og lånebelastning. Store slutreserver og fravær af konkurser i de her afprøvede managerpolitikker er forbehold, ikke bevis for at konkurs er umulig eller at økonomien er optimalt svær. Der er ikke indført nye økonomiske satser; yderligere kalibrering kræver bredere test og godkendelse. AI-modstanderne er stadig ratingbaserede uden individuelle formationsvalg.

Rå scenarieresultater inkl. formationer, spillestile, forventede point, sæsonpositioner og økonomiske nøgletal: [docs/6c-career-results.json](docs/6c-career-results.json).

### 6D – Brugeroplevelse og afsluttende kvalitetssikring

- Kampdagens status er afledt af den eksisterende gemte spiltilstand: spillerkøb, startopstilling, kampklar, live, afventende straffespark, pokalforberedelse og ugeafregning. Andre hovedsider viser et direkte link til den relevante næste handling; det afslører aldrig det låste kampresultat.
- I Kampe vises modstander og hjemme/udebane før opstillingen. Genveje til formation/spillere, taktik og kampstart flytter kun fokus og ruller til det valgte afsnit – de starter ikke kampen. Genvejen til kampstart vises først med mindst otte aktive spillere. Efter kickoff, slutfløjt og ugeafregning flyttes fokus til den nye kampfase, når den aktuelle kampfane er åben. Historik og pokaloversigt afbrydes ikke automatisk.
- Sidste valgte formation og spillere ændres ikke af UI-revisionen. En gemt kampklar opstilling viser banen med kompakte pladser og et sammenfoldet valg af spillere; tryk på en position åbner redigeringen af netop den plads. Uden kampklar opstilling er spillerlisten åben. Ingen automatisk udskiftning.
- Hovedmenuen har syv punkter med tydelig aktiv side, mindst 44 px høje knapper og to rækker på smalle skærme. Genstart/nulstilling findes under Klub → Spilindstillinger med fortsat særskilt bekræftelse; den tidligere R-genvej er fjernet for at reducere utilsigtet nulstilling. Genvejene 1–7 bevares. Skift mellem hovedsider nulstiller scrollposition, ikke spiltilstand.
- Bekræftelsesdialoger fokuserer Annuller ved åbning, kan lukkes med Escape og rapporterer fejl med en tilgængelig status. Smalle skærme: fleksible transferkort og formularer, mindre overskrift ved klubvalg, målzoneknapper bevares. Brugerens præference for reduceret bevægelse respekteres.
- Ingen ændringer i regler, taktiske koefficienter, simulation, økonomi eller formatet for gemte spil. 6C's langsigtede simuleringer er derfor fortsat relevante. De syv nye regressionstests i `src/data/matchDay.test.ts` dækker navigationens stadier, minimumsgrænsen, en gemt opstilling, fuldt ligaforløb, pokal med naturligt simuleret uafgjort og straffespark, afsluttede karrierer samt bekræftelse og hovedmenu.
- Praktisk førmåling på den aktive produktionsadresse: ny FC Roskilde-karriere, otte spillerkøb, anbefalet formation og livekamp ved ×5. Startknappen lå 2.339 CSS-pixel fra dokumentets top ved 1363 × 936 viewport. Kampvisningen manglede et direkte link til transfermarkedet ved tom trup. Den tidligere adresse `dk-manager25.vercel.app` gav DEPLOYMENT_NOT_FOUND; den aktive adresse er `www.pelikangames.xyz`. Dette er en adresseobservation, ikke en ændring i domæneopsætningen.
