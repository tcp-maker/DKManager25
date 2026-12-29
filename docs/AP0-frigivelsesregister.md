# AP0 – kanonisk frigivelsesregister
27. december 2026 · Én samlet oversigt over pakkeudgivelser og deres dokumentationsspor. Dette register adskiller afgrænset frigivelse fra offentlig produktion.

## Godkendt frigivelse: AP1 – Gemning og datasikkerhed

| Felt | Autoritativ reference |
|---|---|
| Oprindeligt grundlag | [81298478](https://github.com/tcp-maker/DKManager25/commit/81298478c2de450b5f399498d3df2070bd3ebb9d) |
| Godkendt/versionslåst revision | [f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d](https://github.com/tcp-maker/DKManager25/commit/f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d) |
| Låst AP1-gren | [work/ap0-restart-from-ap1](https://github.com/tcp-maker/DKManager25/tree/work/ap0-restart-from-ap1) |
| Teknisk CI | [52101462494](https://github.com/tcp-maker/DKManager25/actions/runs/52101462494): 272/272, 42 suiter, typecheck/webbuild PASS |
| Android | [52099902390](https://github.com/tcp-maker/DKManager25/actions/runs/52099902390), identiske kompilerede webaktiver, Android APK/Gradle PASS |
| Praktisk browser | [Verifikationsprotokol](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119294629) |
| Samlet brugeraccept | [8119317591](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119317591) |
| Rådatavalidering | [AP1-RV01](AP1-RV01.md), [godkendelse](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119481667) |
| Råarkiv | Privat DKManager25_AP1_RV01_rawdata.zip, 4.388.483 bytes; SHA-256 2b9407e00baaf67fb9e95407feff361d5ccce38a089fca1f3150f0d2d0b98fa9 |
| Særskilt frigivelse | [Brugergodkendelse og beslutning](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119567045), 27/12/2026 |
| Frigivet deployment | [READY-preview – eksakt f3ed8e4b](https://vercel.com/tcp-maker/dk-manager25/3ye6podXE3ByLoNNHxYiay1vrFez), [autoriseret app](https://dk-manager25-otplax8us-tcp-maker.vercel.app/). Ikke offentlig produktionspromotion. |
| Forbehold | Kandidat ikke fysisk testet på iOS/Android; Android-lint 18 advarsler og 6 baselinefiltrerede fejl; to native eksempeltests; automatisk reinstall/cloud-restore ikke implementeret. |
| Næste pakke | AP1+AP2 på ny isoleret arbejdsgren fra godkendt f3ed8e4b, først kravafstemning, ingen AP3-kode. |

Ingen ny test/deployment ved frigivelse, da exact kandidat allerede er READY. Ingen ændring af public domains eller prod. AP1 historisk produktionsfrigivelse 23/12 dokumenteres separat (81298478). Den nye frigivelse er et revisionslåst, autoriseret implementeringsgrundlag.

## Isoleret godkendelse: AP2 – Integreret karriere- og stresstest (ikke kumulativ frigivelse)

| Felt | Autoritativ reference |
|---|---|
| Foregående godkendt grundlag | [AP1 f3ed8e4b](https://github.com/tcp-maker/DKManager25/commit/f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d) |
| Godkendt isoleret AP2-revision | [05884da950f5d951aee9d989067a713b40d787b6](https://github.com/tcp-maker/DKManager25/commit/05884da950f5d951aee9d989067a713b40d787b6) |
| AP2-arbejdsgren | [work/ap0-ap1-ap2](https://github.com/tcp-maker/DKManager25/tree/work/ap0-ap1-ap2), verificeret identisk med godkendt kandidat |
| Ændringsområde | Otte tilføjede QA-, CI- og dokumentationsfiler; nul produktfiler. AP1 uændret; AP3 ikke indført. |
| Teknisk CI | [52105726464](https://github.com/tcp-maker/DKManager25/actions/runs/52105726464), 7/7 jobs, 11/11 preflight, 60/60 fulde 20-sæsoners karrierer, 0 fejl/skip |
| Rådatavalidering og analyse | [RV01 preflight](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8120809447), [RV02 samlet rapport](AP2-RV02-samlet-vurdering.md), 1.200 sæsoner, 26.400 ugentlige afregninger, 651.753 afledte rådatakontroller, 0 afvigelser |
| Råarkiv | Privat DKManager25_AP2_RV02_rawdata_analysis.zip, 22.412.752 bytes; SHA-256 6c35a8d08e3a37fb553f69a672c1262ac6cef6ea5dea7403e447b3533e897db4; inkluderer RV01 |
| STOP A – samlet isoleret brugeraccept | [Brugergodkendelse 27/12/2026](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8121604549) – PASS med dokumenterede A10-forbehold |
| Forbehold | Materiel balanceanalyse, ikke endelig økonomisk kalibrering; betydelig likviditetsakkumulation, ingen naturlige lån/konkurser, intet realiseret akademisalg. Historiske AP1 npm-audit/Node-engine-forbehold afhjælpes og verificeres særskilt under STOP C; mobile forbehold fastholdes. |
| STOP B – AP0's aktuelle overgangskontrol | [Kandidat b626b86b](https://github.com/tcp-maker/DKManager25/commit/b626b86b32b93af9885756b675a89b3089e7267b), [CI 52117192152](https://github.com/tcp-maker/DKManager25/actions/runs/52117192152) success: 283/283 tests, 45/45 suiter, typecheck/build PASS, 37/37 kildehashes, alle 7 AP2-præflight-kilder bevaret, 7/7 webbuild-hashes mod AP1 APK. [RV01 samlet](https://github.com/tcp-maker/DKManager25/blob/d444f2d4f3471cae01ec449bc0a43b6a18b0ee5f/docs/AP0-AP1-AP2-RV01.md) teknisk PASS; [samlet brugeraccept GODKENDT 27/12/2026](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8125607540) med dokumenterede forbehold. |
| Kumulativt råarkiv | Privat DKManager25_AP0_AP1_AP2_RV01_rawdata.zip, 456.652 bytes, SHA-256 845286b82e9747a3cb10a353f560e6d98666ba3ed5d04bbb2662bf3e7bd99b52. |
| Sikkerhedsforbehold og afhjælpning | Oprindelig RV: 8 udviklingspakkeposter, 0 produktion. [Sikkerhedsplan](AP0-STOP-C-sikkerhedsafklaring.md); [kandidat 5e04b8a8](https://github.com/tcp-maker/DKManager25/commit/5e04b8a8c527daa29968a700aeb1490ffbfeb786) på særskilt sikkerhedsgren: kun dev-lock ændret, 48 lock-poster, produktionsposter identiske, lock-baseret audit 0/0. [Preflight-rapport](AP0-STOP-C-sikkerhed-kandidat.md). [Én samlet verifikationskørsel 52142950933](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933) startet på [abe7bcfe](https://github.com/tcp-maker/DKManager25/commit/abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a). Kun særskilt CI-workflow tilføjet, lock og produkt uændret. |
| STOP C – kumulativ frigivelse | STOP B godkendt. [CI/Android 52142950933](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933) 2/2 success; 283/283 tests, 45/45 suiter, 0/0 installerede auditfund, 39/39 kildehashes, 7/7 web/APK-aktiver og 4/4 originale artefakter afstemt. [Sikkerheds-RV01](AP0-STOP-C-RV01.md) teknisk PASS. Eksisterende [READY-preview](https://vercel.com/tcp-maker/dk-manager25/6oHo5X1bG6mAVdJbDR6rKJ3WEqvx) på eksakt abe7bcfe; 6/6 bytes identiske og HTML original + Vercel feedback-script. Fire buildaktiver ændret mod STOP B; [praktisk slutverifikation](AP0-STOP-C-praktisk-slutverifikation.md) 4/4 PASS: BK Frem-opstart, køb/gemning, reload med 1 spiller og budget 9.100.000 kr., faktisk JSON-eksport med 10/10 afledte feltkontroller. [STOP C – samlet brugeraccept GODKENDT 27/12/2026](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126207251) på eksakt abe7bcfe, med dokumenterede forbehold; [særskilt afgrænset frigivet 27/12/2026](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126242110), se samlet frigivelsesafsnit. Ingen offentlig promotion. AP3 afventer særskilt næste trin. |
| Sikkerheds-RV råarkiv | Privat DKManager25_AP0_security_RV01_rawdata.zip, 4.401.071 bytes, 85 filposter; SHA-256 3bb48b1e45dde5d915eff2efa2a03b59992a556c8aaa4194715774aa903dcfc5. ZIP CRC og samtlige manifesthashes verificeret. |
| Praktisk råarkiv | Privat DKManager25_AP0_STOP_C_practical_rawdata.zip, 31.147 bytes, 6 filposter; SHA-256 a91b660f3c892e1e463c668a3eefdab0632449be8763aa3f8f222c90c8a07a04. Faktisk JSON-download 295.270 bytes, kontrolprogram, resultater, protokol, deploymentmetadata og SHA-256-manifest. |

AP2-kandidaten er låst som særskilt godkendt QA-grundlag. Den kumulative AP1+AP2-revision abe7bcfe er godkendt ved STOP C og særskilt afgrænset frigivet som dokumenteret nedenfor. Main/produktion holdes uændret.

## Godkendt kumulativ frigivelse: AP1+AP2 – gemning, datasikkerhed, karriere- og stresstest

| Felt | Autoritativ reference |
|---|---|
| Foregående frigivelse | [AP1 f3ed8e4b](https://github.com/tcp-maker/DKManager25/commit/f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d) |
| Godkendt og frigivet revision | [abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a](https://github.com/tcp-maker/DKManager25/commit/abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a) |
| Låst kumulativ gren | [work/ap0-ap1-ap2-security](https://github.com/tcp-maker/DKManager25/tree/work/ap0-ap1-ap2-security) – HEAD kontrolleret identisk ved frigivelse. AP1, AP2 isoleret og STOP B-grene ligeledes kontrolleret uændrede. |
| STOP A, B, C | [A](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8121604549), [B](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8125607540), [C](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126207251) – alle godkendt med dokumenterede forbehold. |
| Teknisk og praktisk evidens | [CI 52142950933](https://github.com/tcp-maker/DKManager25/actions/runs/52142950933) 283/283 tests, 45/45 suiter; [sikkerheds-RV01](AP0-STOP-C-RV01.md) PASS, 0 auditfund; [praktisk slutverifikation](AP0-STOP-C-praktisk-slutverifikation.md) 4/4 PASS, 10/10 afledte JSON-kontroller. AP2's 60/60 karrierer, 1.200 sæsoner fra isoleret evidens. |
| Råarkiver | Isoleret AP2 RV01/RV02, AP0-AP1-AP2 RV01, sikkerheds-RV01 og praktisk STOP C-arkiv: referencer, størrelser og SHA-256 ovenfor. Ingen nye gentests. |
| Frigivelsesbeslutning | [Særskilt afgrænset frigivelse 27/12/2026](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126242110), efter brugerens »Næste trin« direkte efter godkendt STOP C. |
| Frigivet deployment | [READY-preview – eksakt abe7bcfe](https://vercel.com/tcp-maker/dk-manager25/6oHo5X1bG6mAVdJbDR6rKJ3WEqvx), [autoriseret app](https://dk-manager25-6kqp52383-tcp-maker.vercel.app/), target null. |
| Afgrænsning | Ingen AP3. Ingen ny deployment, CI, merge eller offentlig produktionspromotion. Main 419ddb32 og tidligere produktion dpl_Gbu8mxLNk4qsx8KTdySLeNuwixe7, inklusive www.pelikangames.xyz-alias, verificeret uændret. |
| Forbehold | A10: materiel balanceanalyse, betydelig likviditetsakkumulation, ingen naturlige lån/konkurser og intet realiseret akademisalg. Ingen fysisk iOS/Android-verifikation af kandidat; 18 lint-advarsler og 6 baselinefiltrerede fejl; automatisk reinstall/cloud-restore ikke implementeret. 0 npm-auditfund er ikke garanti for absolut sikkerhed. |
| Næste pakke | AP0-overgang AP1+AP2 → AP1+AP2+AP3: først kildemæssig og planmæssig afstemning af tidligere AP3-arbejde, dernæst ny isoleret AP3-gren fra abe7bcfe. Ingen tilbageførsel af gamle AP3-ændringer uden afstemning. |

AP1+AP2 er et revisionslåst, autoriseret implementeringsgrundlag. Offentlig produktion er fortsat en eksplicit historisk undtagelse og skal ikke forveksles med denne afgrænsede frigivelse.

## Aktiv overgang: AP3 isoleret → [AP0]+AP1+AP2+AP3

| Felt | Autoritativ reference |
|---|---|
| Brugerbeslutning | [Genoptagelse af AP3 isoleret, efterfulgt af kumulativ overgang](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126426291) |
| Isoleret arbejdsgren | [work/ap3-isolated-from-ap1-ap2](https://github.com/tcp-maker/DKManager25/tree/work/ap3-isolated-from-ap1-ap2), oprettet fra eksakt frigivet abe7bcfe; identical, 0 foran/bagud, 0 ændrede filer ved oprettelse. |
| Kildemæssig afstemning | [AP3-isoleret-genoptagelse](AP3-isoleret-genoptagelse.md): 13 historiske produktfiler, 44 versionsbundne kildekopier genhashverificeret; bevar AP1-lagring og AP2-matrix/CI, selektiv portering. |
| Status | [Korrektionsspecifikation v1.0](AP3-korrektionsspecifikation-v1.md) godkendt til udvikling [#106](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8126625899). Aktiv udviklingsrevision [d07c7691](https://github.com/tcp-maker/DKManager25/commit/d07c7691b47e08de87c8246ecbb0c03309113b45), 19 filer mod abe7bcfe, 11 produkt og 8 QA/reference. V2-forsøgsmanager, rådata/terminalbro, selvstændig raw audit og kontrolfixtures udarbejdet; afgrænset TypeScript-kildekontrol uden fejl, ingen fuld præflight eller gameplaytests. [AP3 samlet arbejdsoversigt](AP3-samlet-arbejdsoversigt.md). Næste: luk udviklings-/testkontrakt, vælg normativ manager særskilt og klargør samlet isoleret præflight. RV1–14 er historisk evidens, ikke aktuel accept. |
| STOP A (AP3) | Udestår: 100 % af obligatoriske P1–P10 individuelt/samlet, låst A/B/O, RV og samlet brugeraccept. |
| Efterfølgende AP0-overgang | Først efter STOP A: særskilt kumulativ kandidat AP1+AP2+AP3, ændrede afhængigheder og kompatibilitet kontrolleres, STOP B/C og særskilt frigivelse. Main/offentlig produktion uændret. |

## Ny afvigelse og forbedringspunkt – lagringsfilens størrelse (28. december 2026)

AP3's færdige 20-sæsoners rådata dokumenterer en mulig tabsfri lagringsbesparelse på ca. **83,6 %**, fra ca. **3,54 MB til 0,58 MB pr. aktiv gemning** målt som UTF-16-bytes i browserlager (tre reelle terminaltilstande). Offline gzip+Base64-prøve, dekomprimeret JSON identisk; ingen produktimplementering eller ændring af historiske godkendelser. Den strenge stadionspecifikke kvoteport er fortsat ikke bestået. Se målinger, afgrænsning og foreslåede acceptkontroller i [AP0's kumulative styringsplan](AP0-kumulativ-genoptagelse-og-AP3-korrektionsplan.md#ny-ap0-overgangsnote--tabsfri-lagringsbesparelse-filstørrelse-28-december-2026). Funktionel tilknytning AP1, AP0-overgangskontrol, særskilt revisionsbundet RV og STOP A/B/C før integration; main og den låste AP1+AP2-frigivelse uændret.

### Supplerende lokal RV – afgrænset lagringskladde, 28. december 2026

**Ikke godkendt eller frigivet:** lokal forsøgsrevision `b5d00890d12312ebebbb26136bf7027d13c6c6be` mod den lokale AP3-pilotrevision `0e3c80ff5897c0c8a8944a42fea8465d4dedd758`. 18 faktiske afsluttede karrieregemninger: identisk JSON før/efter og 88,25–89,08 % UTF-16-besparelse (64,95–67,45 % i UTF-8) med ny synkron tabsfri, versionsmærket codec. Aktiv + reserve + 3 historikversioner verificeret i begge simulerede 5 MiB-kvotemodeller; 0 afvisninger, kompatibel læsning af tidligere gemninger, detektion af beskadigelse og reservegendannelse. Historikgrænsen uændret. 39/39 fokuserede tests, TypeScript PASS; bred regression 327 bestået, én manglede karriereindeks og bestod derefter særskilt 20 sæsoner/440 uger (328/328 forskellige korrekt konfigurerede lokale tests; ikke ny 60-karrierers AP2-godkendelse).

Matchet AP3-stadionscenarie (Superliga/balanced/hold, identisk seed, 20 sæsoner): før 10/11, efter 11/11 diagnostisk PASS; kvoteafvisninger 567 → 0, primære kvotegentagelser 2 → 0, 2.783 verificerede aktive gemmepunkter, 2.306/2.306 sammenlignelige hændelser og sluttilstande identiske. Aktiv terminalgemning 3.540.420 → 402.636 UTF-16-byte. Uændrede økonomi- og acceptkriterier. Råarkiv: [DKManager25_AP0_RV_lagringsbesparelse_2026-12-28.zip](https://chatgpt.com/library?file_id=libfile_dff9093d130c8191a94f2e27070dd3ed&account_id=personal); SHA-256 `ece1170f76939187b01a809006a94268d9f2195e6a6c08b17d68a4f7c4223b3d`.

Oprindelig AP3-pilot før korrektion: 24/24 teknisk PASS, 5/24 materielt PASS; alle 12 stadionscenarier fejlede kun den strenge lagerport, syv økonomiscenarier har fortsat B1/B2/B3-afvigelser. [Resterende 18 rådata og samlet klassifikation for 24](https://chatgpt.com/library?file_id=libfile_47796bba16b88191af08644beb608265&account_id=personal) supplerer [første seks](https://chatgpt.com/library?file_id=libfile_2408e4b154588191be121d6dc465a03b&account_id=personal). Udestår: 11 matchede stadionscenarier, praktisk Chrom(e/ium), WebKit/iOS/PWA og Android, migration/rollback (ældre klient kan ikke læse nyt format, ekstern kompatibel JSON nødvendig), mobil performance og særskilt STOP A/B/C. Chromium-binærfil manglede i den lokale testmaskine, derfor ingen faktisk browserverifikation. Ingen ændring af main, autoriseret AP1+AP2 eller AP3-kriterier.

### Supplerende RV – alle 12 stadionscenarier og praktisk Chromium, 28. december 2026

**Diagnostisk PASS, ikke formel STOP-godkendelse.** Samme lokale kandidat `b5d00890d12312ebebbb26136bf7027d13c6c6be`, samme seed, alle fire divisioner og hold/expand/adapt. **12/12 scenarier, 132/132 individuelle kontroller, 20.000/20.000 uafhængigt verificerede state-commits, 31.664 verificerede gemmepunkter, 30.620/30.620 sammenlignelige hændelser identiske**, alle afsluttende tilstande identiske. Kvoteafvisninger 6.134 → 0, primære kvotegentagelser 0. Terminalgemninger samlet 42.814.140 → 4.726.836 UTF-16-byte (88,96 % besparelse, per scenario 88,60–89,17 %). De fire afbrudte delforløb er bevaret særskilt og ikke klassificeret; kun syv uafsluttede scenarier blev genstartet efter miljøtab, med eksakt uændret package-lock og 39/39 målrettet regression.

**Praktisk browserverifikation:** rigtig isoleret Chromium 158.0.8127.0 (headless, faktisk localStorage, bundlet produktkode; ikke PWA eller fysisk mobil). Gammel gemning migreret; aktiv, reserve og tre historiske gemninger intakte efter sidegenindlæsning og fuld genstart af browserprocessen. Reel QuotaExceededError uden dataændring; CRC-korruption detekteret, reserve gendannet, sletning verificeret. Ingen sidefejl. Fem kopier 2.020.432 UTF-16-byte/3.028.758 UTF-8-byte. Dette erstatter forbeholdet om manglende Chromium-binærfil i den foregående RV-note. Råarkiv: [DKManager25_AP0_RV_12_stadionscenarier_2026-12-28.zip](https://chatgpt.com/library?file_id=libfile_ef3db2bd27348191bad82983da9a73c1&account_id=personal); SHA-256 `b8070ad1080111a0f27e40dc1c6ee3e05c91f433d19a56404a226d1800533be1`. Første match findes fortsat i det tidligere AP0-RV-arkiv; dette arkiv indeholder de øvrige 11 komplette rådata, alle 12 afstemninger, browserharness og afbrudte delrådata.

Udestår fortsat fysisk WebKit/iPhone/PWA og Android, ekstern JSON-eksport/import og rollbackøvning på særskilt autoriseret kandidat, mobil performance og særskilt STOP A/B/C. De syv økonomiske balanceafvigelser behandles separat som AP3-diagnose; ingen ændring af satser eller tærskler. Main og den låste AP1+AP2-frigivelse ændres ikke.

### Supplerende praktisk JSON-kontrol – ekstern eksport/import og codec-rollback

**3/3 funktionelle Chromium-kontroller PASS**, faktisk SaveBackup-komponent og GameProvider fra kandidat `b5d00890d` og ældre AP3-pilot `0e3c80ff`: eksportknap og faktisk download af kompatibel backup-v1 JSON på 6.590.934 bytes; identisk JSON-state ved ny import, samt gammel UI-import og gemning i `dkm-dictionary-1`. Direkte gammel læsning af det nye `dkm-lz-1` giver forventet corrupt/ukendt format; ekstern backup er dermed en verificeret afgrænset codec-rollback-vej på identisk gameplaygrundlag. Ikke test af egentlig tilbagerulning til frigivet AP1+AP2, fysisk mobil, PWA eller iPhones Arkiver. Første harness havde en modulsti- og en JSON-semantikfejl, bevaret i rålog; ingen produktkodeændring. [DKManager25_AP0_RV_JSON_eksport_import_rollback_2026-12-28.zip](https://chatgpt.com/library?file_id=libfile_7c1afea1e37c8191a959aa7f596902bb&account_id=personal); SHA-256 `e7e55f74b2e67a2e43a9d053ae1955bf492fb1c8ce14aec26a143ce81e8d3c3a`. Fysisk iOS/PWA/Android, mobil performance, evt. versionsspecifik migrations-/rollbackplan og STOP A/B/C udestår. Ingen integration.

## Kilde- og grenoprydning

| Kilde | Klassifikation | Håndtering |
|---|---|---|
| work/ap0-restart-from-ap1 / f3ed8e4b | Låst AP1-frigivelse | Bevar uændret. |
| work/ap0-ap1-ap2 / 05884da9 | Låst isoleret AP2-kandidat | STOP A passeret; bevar uændret. |
| work/ap0-ap1-ap2-cumulative / b626b86b | Låst teknisk godkendt AP1+AP2-kandidat | STOP B godkendt, auditforbehold registreret; afhjulpet på særskilt sikkerhedsgren, bevaret som historisk grundlag. |
| work/ap0-ap1-ap2-security / abe7bcfe | Låst AP1+AP2-frigivelse | Godkendt teknisk grundlag + dev-lock 5e04b8a8 + separat workflow; alle STOP-porte passeret, særskilt frigivet. Bevar uændret som eksakt grundlag for ny AP3-arbejdsgren. |
| work/ap3-isolated-from-ap1-ap2 / abe7bcfe ved oprettelse | Aktiv isoleret AP3-arbejdsgren | Udvikl kun selektivt afstemt AP3; godkend isoleret før kumulativ integration. |
| analysis/ap0-cumulative-restart-plan | Kanonisk AP0-dokumentation | Opdater kun beslutninger, kildeindeks, status og RV-rapporter; ingen produktintegration. |
| main / 419ddb32, [produktion READY](https://vercel.com/tcp-maker/dk-manager25/Gbu8mxLNk4qsx8KTdySLeNuwixe7) | Midlertidig historisk produktionsundtagelse | Frys uden reset/revert. Offentlig produktion ændres først efter en godkendt samlet kandidat, sikker funktions-/saveovergang. |
| 5237733c / tidligere AP2 QA | Historisk evidens | Genbrug kun afstemte test-/udviklingselementer under AP2, ikke implicit godkendelse. |
| AP3.1/main og tidligere AP3-kandidater/RV1–RV14 | Historisk kildegrundlag, ikke godkendt kandidat | Bevar al unik kode og rådata; selektiv afstemning på ny AP3-arbejdsgren; ingen overførsel til frigivne AP1/AP2-grene. |

Ved næste udgivelse tilføjes ét nyt registerafsnit for den aktuelle kumulative revision. Ingen af fremtidige AP-pakker udvikles via registeret. Oprydning indbefatter sporbarhed, versionsdisciplin, fjernelse af redundante arbejdsreferencer i aktivt dokumentationsspor og entydig henvisning til historiske resultater; ingen sletning af unikke kilder eller råmateriale.

### AP0 – konsolideret AP3-afhængighed, 29.12.2026
Den lokalt testede tabsfri lager-/codec-korrektion er nu båret med i den særskilte **isolerede** AP3-produktkandidat [7165c509](https://github.com/tcp-maker/DKManager25/commit/7165c509c688cacdb1c83caf483581fc87736481), gren [work/ap3-consolidated-2026-12-29](https://github.com/tcp-maker/DKManager25/tree/work/ap3-consolidated-2026-12-29). 25/25 ændrede src-blobs verificeret mod samlet lokal produktkode; produceret som udviklingskandidat, ikke tidligere AP1/AP2-frigivelse. Main og låst AP1+AP2 fortsat identical. De tidligere målte 88,96 % lagerbesparelser tilhører den tidligere 12-stadion-RV, ikke ny måling på denne gren. Afgrænsede aktuelle mock-lagringstests og regressioner bestået lokalt; praktisk final kandidat/PWA/migrations-/rollbackkontrol, STOP B/C samt særskilt release udestår. [Aktuel AP3-gate](AP3-konsolideret-gate-2026-12-29.md).
