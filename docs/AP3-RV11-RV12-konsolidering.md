# AP3 – konsolidering af RV11 og RV12 (26. december 2026)

**Diagnostisk konsolidering afsluttet. Beslutningsport før videre test.** Ikke en ny rådatavalidering, en ny simulation, en produktændring eller en formel AP3-godkendelse.

## 1. Kilder og dækningsgrad

- [RV11](AP3-RV11.md) / [maskinresultat](AP3-RV11-results.json): gentest 10.4, run 52010694217.
- [RV12](AP3-RV12.md) / [maskinresultat](AP3-RV12-results.json): gentest 10.5, run 52014089360.
- [Låst materialemanifest](../scripts/ap3-material-manifest-v1.json), ingen ændring.
- Kildetests bekræftet teknisk 6/6 + 19/19 jobs. Begge auditresultater er hentet fra den låste fælles GitHub-revision og byte-afstemt mod de lokale verifikationsfiler. Konsolideringens separate program kontrollerer hashes, præcist grid, nøgletal, regnskabsbroer og marginer.

| | RV11 | RV12 | Samlet |
|---|---:|---:|---:|
| Kandidatkarrierer | 4 | 8 | 12 |
| Matchede referencer/kontrolkarrierer | 4 historiske | 8 samtidige | 12 |
| Kandidatsæsoner | 80 | 160 | 240 |
| Kandidat-ugeposter per ligascope/pokalscope | 1.760 | 3.520 | 5.280 |
| B1 bindende kandidatkontroller | 16/16 | 16/16 | 32/32 |
| B2 bindende kandidatkontroller | 16/16 | 16/16 | 32/32 |
| B3 bindende kandidatkontroller | 4/4 | 8/8 | 12/12 |
| Samlede bindende kandidatkontroller | 36/36 | 40/40 | 76/76 |

Fuld kandidatdækning 3 managerprofiler × 4 divisioner på **ét** fælles diagnostisk seed. 20 nye karrierer (400 sæsoner, 8.800 ligaposter og 8.800 pokal-scope-poster), dertil 4 historiske matchede referencekarrierer (80 sæsoner, 1.760 liga-ugeposter). Referencerne i RV11 havde ikke identisk ny pokal-instrumentering. De 76 er kandidatkontroller, ikke samlet kontrol-/kandidatresultat: historisk forsigtig D0 S20 B2 = 3,255140 (over 3); den kandidat blev 2,579467. Aggressiv B1 og B2 er hver 16 kandidatobservationer, ikke bindende tests. B5: 60 unikke bindende statiske celler, 180/180 verificerede gentagelser i tre prober; 20 unikke observationsceller. Ikke 180 selvstændige scenarier.

## 2. Resultater og læring

- R4/topdesign: ens marginal referencekapacitet (500 i forsøget), samt samme marginale omkostningsregel for faktisk afregnede liga- og pokalhjemmekampe; kandidattarif A120 stadig diagnostisk. Ved fire forsigtige par er øvrige årsregnskaber, ligaugeposter og registrerede sportslige sammenligningstal uændrede. For de otte balancerede/aggressive par ændres sport og øvrigt netto; derfor er direkte omkostning og indirekte følgevirkninger adskilt.
- Samlet regnskabsbro for 12 kandidatpar: −125.212.800 kr. direkte pokalomkostning + 10.570.800 kr. øvrigt netto = −114.642.000 kr. slutkasseændring. Summen er en afstemning over alternative spilforløb, ikke et virkeligt samlet regnskab eller en kausal effektstørrelse.
- Samtlige kandidater har fuld20 og positiv afgifts-eksponering; 11/12 uden negative afregningsuger. Aggressiv D3 S8/U13 −82.800 kr., uge 14 +35.200 kr.; B3 = 1 mod maksimum 44. Ingen pokalkamp eller pokalomkostningspost i selve den negative uge.
- Ingen nye materielle fejl på kandidatgitteret. Der er fortsat konkrete observationspunkter; bestået er ikke det samme som optimal balance.

## 3. Prioriterede marginaler

| Prioritet | Kandidat / tidspunkt | Observation | Afstand til eksisterende krav |
|---|---|---:|---:|
| Høj | Balanceret D3 S5 | B2 0,267802 | 0,017802 eller 170.450 kr. over nedre grænse |
| Høj | Aggressiv D3 S8/U13 | -82.800 kr. | B3 1/44; positiv næste uge |
| Høj | Forsigtig D0 S20 | B2 2,579467 | 6.536.600 kr. under øvre grænse; tidligere over |
| Mellem | Balanceret D2 S5 | B2 0,299910 | 475.200 kr. over nedre grænse |
| Mellem | Balanceret D0 S10 | B2 0,301513 | 626.350 kr. over nedre grænse |
| Mellem | Balanceret D1 S5 | B2 0,319298 | 731.550 kr. over nedre grænse |
| Mellem | Forsigtig D2 S5 | B1 0,022206 | 0,022206 over nedre grænse; nærmeste bindende B1-marginal |

Aggressiv D3 S10 B2 0,085411 er en observation, ikke en ny grænse/fejl. Balanceret D2 er det eneste af 12 par med højere slutkasse i kandidaten (+6.991.900 kr.), trods direkte udgift 11.384.400 kr. Den øvrige nettodifference er +18.376.300 kr. Dette er et samspilsresultat og ikke belæg for at en omkostning i sig selv øger indtægt.

## 4. Nytte pr. tidsforbrug: stop og vælg

Den oprindelige mulighed for trin 4/4 var et fuldt ekstra diagnostisk seed (12 matchede par, 24 karrierer, op til 480 sæsoner; ved samme jobstruktur 27 tekniske jobs). Det giver bred generaliserbarhed men stor del afprøvning uden identificerede kandidatfejl og ingen direkte reduktion af det låste formelle acceptprogram.

**Anbefaling:** undgå endnu en fuld diagnostisk matrix som standard. Brug kun en målrettet ekstra diagnostisk kørsel, hvis den kan afgøre et konkret valg om produktkandidaten. Forslag: forsigtig D0 (kendt historisk B2-fejl), balanceret D3 (mindste bindende reservemargin), aggressiv D3 (eneste negative uge). Ét nyt diagnostisk seed, separat fra de reserverede accept-seeds, tre matchede par = seks karrierer/op til 120 sæsoner. Ved samme jobstruktur ni jobs; 75 % færre karriereforløb end fuld ekstra matrix. Besparelsen er scenarievolumen, ikke en garanteret besparelse i vægurtid eller CI-minutter, da jobs er parallelle, og wall-clock/arbejdstid er ikke opmålt. Udvid kun ved ny systematisk fejl, uklar afstemning eller et reelt produktvalg. Balanceret D2 og forsigtig D2 m.fl. overføres til formel matrix eller til betinget deltest, ikke glemt.

Alternativ: afslut diagnostik nu, fastlæg reel produktkandidat med særskilt godkendelse, kør låst isoleret acceptprogram (120 planlagte scenarier: 36 økonomi + 36 stadion + 36 H5 + 12 P10; særskilte individuelle kontroller og øvrige porte). Det er den faktiske afslutningsvej. Diagnosesucces kan ikke erstatte accept. Ingen reduktion i bindende kriterier, og P10 skal bestås.

Næste beslutning: Er den ekstra målrettede afprøvning nødvendig for at vælge produktspecifikation, eller skal vi gå direkte til kandidatklargøring? Ingen test startet; ingen ny tarif besluttet. Brugeren godkender separat faktisk produktkandidat og integration. AP0 overligger; AP1, AP2, AP3 individuelle porte og udgivelsesrækkefølge fastholdes.

## 5. Reproducerbarhed

```sh
python scripts/ap3-rv11-rv12-consolidate.py docs/AP3-RV11-results.json docs/AP3-RV12-results.json scripts/ap3-material-manifest-v1.json /tmp/rv-consolidated.json
```

[Maskinresultat](AP3-RV11-RV12-results.json). To kørsler var byte-identiske, SHA-256 29bf2248cae96f6a56bbed04a05ace4f4e6fc11fb9667bed1e6d2c3ca2b7618e. Sammendraget er ikke en ny selvstændig rådataverifikation.
