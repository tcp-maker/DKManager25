# Testmodel A1.1
Godkendt arbejdsforløb 26. december 2026. A1.0 bevares historisk. A1.1 udvider, ikke erstatter, de eksisterende A0/HΣ-gates.

## Referencegrundlag
109 tidligere kontroller + 10 isolerede A2-T1-deltests (51866523439) + 12+12 økonomiaudit-job (51866513054, 51866523346) = 143/143 gennemført og bestået. Blandede tælleenheder; gentagne audits er ikke uafhængige scenarier. A2-T1 kontrollerer eksisterende funktioner, ikke materiel økonomisk balance. Negativ kontrol er assertion-kontrol, ikke fuld produktmutationstest. Rålogs fra de sidste 24 audit-job er endnu ikke analyseret samlet. AP3 STOP.

## AP0 – overligger for arbejdspakkerne AP1–AP12
AP0 er det fælles overliggende styrings-, verifikations- og koordineringsniveau for samtlige 12 arbejdspakker. AP(n) betegner en konkret arbejdspakke, hvor n = 1, …, 12. AP0 er ikke en trettende selvstændig forbedringspakke og ændrer ikke de eksisterende delopgaver.

AP0 samler tværgående kravsporbarhed, afhængigheder, konsekvens- og regressionskontrol, samlede STOP/GO-beslutninger samt godkendelses- og udgivelsesrækkefølge. De konkrete AP(n)-gates og deres evidens bevares; AP0 kan ikke erstatte individuel eller samlet brugergodkendelse. For AP1–AP3 fastholdes de særskilte kumulative udgivelsesporte AP1 → AP1+AP2 → AP1+AP2+AP3, jf. issue #106.

AP0 (arbejdspakkeoverligger) må ikke forveksles med A0 (testmodelniveau inden for AP(n)). Denne strukturelle tilføjelse er dokumentation; teknisk implementering og verifikation af AP0 udestår.

## Bindende AP(n)-proces under AP0
Brugerbeslutning 26. december 2026: Samtlige AP1–AP12 udarbejdes først selvstændigt. Hver AP(n) udvikles og verificeres på eget afgrænset arbejdsgrundlag med egen kravmatrix, revision og dokumenteret testresultat. Nødvendige afhængigheder til allerede godkendte AP'er skal være eksplicitte; flere uafsluttede AP'er må ikke sammenblandes til erstatning for selvstændig AP(n)-verifikation.

1. Udvikling: færdigudarbejd hele den enkelte AP(n) på særskilt arbejdsgren.
2. Selvstændig kvalitetssikring: gennemfør alle relevante obligatoriske tests for AP(n); 100 % bestået, ingen manglende evidens eller uafklarede blokerende afvigelser. Fejl medfører STOP, rodårsagsanalyse, rettelse og ny relevant test.
3. Selvstændig godkendelse: indhent samlet godkendelse af AP(n) efter verificeret beståelse; ingen integrationsgodkendelse ved delvis beståelse.
4. Integration i det kumulative AP-trin: klargør AP(n) sammen med de tidligere godkendte AP'er på særskilt integrationsgrundlag under AP0. Verificér samspil, konsekvenser, samlet regression og alle relevante acceptkrav; indhent særskilt GO/godkendelse før integration på main og udgivelse.

Kumulativt: trin 1 = AP1; trin 2 = AP1+AP2; trin 3 = AP1+AP2+AP3; …; trin 12 = AP1+…+AP12. Trin n må først frigives efter dokumenteret GO ved trin n−1 (for n > 1), selvstændigt GO for AP(n) og samlet GO for trin n. AP0 er overligger for alle trin og fører dokumenteret STOP/GO, uden at erstatte brugerens godkendelser. Den selvstændige udvikling kan foregå på separate arbejdsgrene; den kumulative integration og udgivelse følger fast rækkefølge. Historiske afvigelser håndteres via issue #106 uden automatisk rollback.

## Hierarki
AP0 → AP(n), n = 1–12 → A0 × HΣ → A0 og HΣ → individuelle A(n)/H(n) → relevante krydstests. Diagnostiske tests må foregå før gates, men giver ikke accept. Verificerende tests kræver relevante forudsætninger bestået på kompatibel revision. Dokumentér krav, fixture, seed, revision, forventning, faktisk resultat og evidens. Genbrug kun evidens med dokumenteret relevans.

## Overliggende verifikation
V1 kravsporbarhed: alle godkendte krav har dokumenteret test og resultat.
V2 dækning: alle obligatoriske individuelle og relevante krydstests har evidens; fravalg begrundes.
V3 samspil: A0, HΣ og deres tværgående gate er bestået.
V4 konsekvenser: relevante afhængige arbejdspakker er regressionskontrolleret.
V5 regression: samlet obligatorisk regression bestået.
V6 modelkvalitet: negative kontroller, gate-fejl, manglende evidens og revisionsmismatch detekteres.
V7 anvendelighed: relevante praktiske scenarier og materielle acceptkrav verificeret.
V8 STOP/GO: V1–V7 bestået, ingen uafklarede blokerende afvigelser, samlet brugergodkendelse særskilt før integration.

## Teknisk afgrænsning
Første implementering er en isoleret gate-test med syntetisk evidens. Den beviser ikke AP3-accept. Faktisk evidensintegration, kravmatrix, materielle grænser og resterende A/H-tests udestår. Ingen integration på main.
