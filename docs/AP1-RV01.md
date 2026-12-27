# AP1-RV01 – rådatavalidering før frigivelse
27. december 2026 · DKManager25 · AP0's frigivelsesport. **Rådata afstemt; fremlagt til brugerens godkendelse. Ingen ny test eller produktændring.**

## Kildegrundlag og sporbarhed
- Oprindelig AP1: 81298478, [CI 51385717049](https://github.com/tcp-maker/DKManager25/actions/runs/51385717049/job/158766852153) og [Android 51385717098](https://github.com/tcp-maker/DKManager25/actions/runs/51385717098/job/158766852805). Originale rålogs: 266/266, 41 suiter, 0 fejl; Android-build bestået.
- Ny AP1-kandidat og testkorrigerede revisioner: 022db2d2 → 33d850d6 → f3ed8e4b. Seks rå joblogs er hentet; alle har checkout af den respektive SHA. Originale rålogs i arkivet er de UTF-8-dekodede svar fra GitHub Actions' joblog-endpoint, ikke en rekonstruktion; SHA-256 beregnet på den gemte eksport. De to aktuelle Android-ZIP-filer er originale artifact-bytes med SHA-256 og størrelse verificeret mod GitHubs registrerede metadata. Rå GitHub-run- og jobmetadata, artifactregister, revisionssammenligninger, Vercel-HTTP-svar, kompilerede browseraktiver og den faktisk eksporterede test-JSON bevares uændret i arkivet.
- Audit.py udlæser hver TAP-test fra logs og adskiller suite- og testresultat. Audit-results.json rummer alle testnavne, udfald, loglinjer, file hashes, sammenligninger, Android XML/lint-opgørelser og rå-JSON-kontrol. Dette er afledte data, ikke rå testresultater.

| CI-forløb | Revision | Test/suiter | PASS | FAIL | Build |
|---|---|---:|---:|---:|---|
| [52099902367](https://github.com/tcp-maker/DKManager25/actions/runs/52099902367/job/161098140451) | 022db2d2 | 272/42 | 240 | 32 | Sprunget over |
| [52100547996](https://github.com/tcp-maker/DKManager25/actions/runs/52100547996/job/161100226769) | 33d850d6 | 272/42 | 271 | 1 | Sprunget over |
| [52101462494](https://github.com/tcp-maker/DKManager25/actions/runs/52101462494/job/161103132984) | f3ed8e4b | 272/42 | 272 | 0 | Bestået |

Typecheck bestod alle tre; 0 skipped/cancelled/todo i samtlige tre testforløb. Selvstændig optælling af TAP-resultatlinjer stemmer med de afsluttende tællere. Samme 272 testnavne med samme multiplicitet i alle tre. Vigtig præcisering: **alle 32 oprindelige fejlede testidentiteter bestod i første gentest**, mens en tidligere falsk bestået formationstest blev afsløret af den korrigerede lagersimulering. Den blev rettet i én testreference og bestod i afsluttende gentest. Netto 31 færre fejl ved første gentest, ikke 31 identiske fejl løst og én oprindelig rest. 272 er antal tests pr. revision, ikke 816 unikke tests. Ingen ny AP2-karrieretest.

## Android – råfiler
[Android-run 52099902390](https://github.com/tcp-maker/DKManager25/actions/runs/52099902390/job/161098141012), revision 022db2d2, build/Gradle/lint bestået. Begge originale artifacts kan åbnes, og ZIP-CRC er kontrolleret.
- [android-reports 17972102315](https://github.com/tcp-maker/DKManager25/actions/runs/52099902390/artifacts/17972102315): 37.515 bytes, SHA-256 f6af5f29a412d38762cea1e0af2b3cba74f9b91f9b0f2c66061f5f2f6d64582a. 16 medlemmer.
- [android-debug-apk 17972286558](https://github.com/tcp-maker/DKManager25/actions/runs/52099902390/artifacts/17972286558): 3.931.720 bytes, SHA-256 c4efeb0aac5111a91704865e423268a667a434aa7eb475daf6da6e07abc098d0. Indre APK 4.292.689 bytes; SHA-256 e5321f785b1ef02089231613e7512004cb06570129b1825fc35ab7c3aff5ca98; APK ZIP-CRC bestået, AndroidManifest.xml og web-index fundet.
- Native XML viser 2/2 **eksempeltests af addition**, ikke klient-/lagerintegration. Lint viser 0 ikke-filtrerede fejl, 18 advarsler; joblog oplyser desuden 6 fejl filtreret af eksisterende lint-baseline. Samme baselinefiltrering er oplyst i den historiske Android-log. Blandt advarslerne er DataExtractionRules: automatisk cloud-/device-transfer-backup kan ikke anses verificeret. Ingen ændring af Android-manifest eller disse regler i AP1-delta. Dette er ikke 100 % fysisk mobilverifikation.
- Byteidentisk faktisk kompileret JS og CSS i APK og eksakte f3ed8e4b Vercel-preview: index-DR_4AVDt.js 434.735 bytes (SHA-256 99e3a73b2c1e4af51bb460591a405fe86605ce04bb3edfaa80677b8aa7ef9fb5) og index-Cxz9-UBE.css 36.032 bytes (SHA-256 cf5c03e90ddf3e9c241d019330947c7673f69b6d0d369f82f1fe9cfdec57469b). Styrker overførbarheden af build-evidens; ikke fysisk klienttest.
- Originale artifacts udløber efter registrerede retentionperioder; arkivet indeholder komplette kopier.

## Praktisk klient – råfil og evidens
[Preview](https://vercel.com/tcp-maker/dk-manager25/3ye6podXE3ByLoNNHxYiay1vrFez) bundet til f3ed8e4b; HTTP 200. [Praktisk verifikationsprotokol](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119294629). Den faktisk downloadede fil, som blev importeret i klienttesten, er bytebevarede 294.940 bytes, SHA-256 b34590b108cbfbe36163cc39ef71ec42656b0914d091910d5d16031c94fbb9ea. Parsed format dkmanager25-backup v1; BK Frem, sæson 1, uge 1, budget 9.500.000, coachLevel 1. Stemmer med UI-evidens ved eksport. Browserens observerede gendannelse og historikrotation er dokumenteret i protokollen; ikke en komplet serie uafhængige rå storage-dumps før/efter hvert klik. Ingen ny fysisk mobil-, korruptions- eller kvotetest; tidligere observationer og tekniske tests er separate fra dette praktiske Chrome-forløb.

## AP0 – frigivelsesport
Rådataafstemning teknisk gennemført. AP1 samlet godkendt med fysisk mobilforbehold [8119317591](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8119317591). RV01 fremlægges til særskilt accept før AP1-frigivelse. Main identisk med 419ddb32, arbejdsgrenen identisk med godkendt f3ed8e4b; ingen AP2/AP3-produktkode overført, ingen tilbageførsel af main/produktion. Frigivelsesbeslutningen skal særskilt håndtere den eksisterende AP3.1-holdige produktion.

Privat råarkiv: DKManager25_AP1_RV01_rawdata.zip, 4.388.483 bytes, 32 medlemmer, SHA-256 2b9407e00baaf67fb9e95407feff361d5ccce38a089fca1f3150f0d2d0b98fa9. Originalt råmateriale ligger i brugerens private arkiv; offentliggøres ikke i denne dokumentationsgren.
