# AP0 – STOP C: praktisk slutverifikation, AP1+AP2
27. december 2026 kl. 18.23–18.24 (dansk tid). **Fire af fire afgrænsede praktiske kontroller bestået.** STOP C afventer særskilt brugeraccept og frigivelsesbeslutning.

## Afgrænsning
Eksakt kandidat abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a på work/ap0-ap1-ap2-security; eksisterende Vercel Preview dpl_6oHo5X1bG6mAVdJbDR6rKJ3WEqvx, READY, target null. [Vercel](https://vercel.com/tcp-maker/dk-manager25/6oHo5X1bG6mAVdJbDR6rKJ3WEqvx). [Teknisk RV01](AP0-STOP-C-RV01.md) dokumenterer eksakte byggeaktiver og samlet CI. Denne protokol supplerer og afklarer det udestående praktiske trin; den erstatter ikke de tidligere rådata.
Test udført i cloudbrowser på særskilt preview-origin. Tidligere adgangsblokering afklaret via Vercels eksisterende autoriserede, midlertidige adgangslink. Ingen adgangsbeskyttelse ændret. Ved første opstart blev klubvalg observeret, ingen eksisterende karriere ændret. Produktion og main ikke rørt.

## Observationsprotokol
| Kontrol | Forventning | Observeret | Udfald |
|---|---|---|---|
| Opstart | Klubvalg og fungerende grænseflade | DKManager25; valgte BK Frem; sæson 1, uge 1, 0/20 spillere, startbudget 9.500.000 kr.; baseline minimum 8 spillere | PASS |
| Gemning | Ét kontrolleret køb opdaterer trup og økonomi og gemmes | Køb af Liam Y. T. Thomsen, ID player-did-0899, back, 35 år, ASI 46, løn 12.800 kr., værdi 400.000 kr. Bekræftelse: købt for 400.000 kr.; trup 1/20, budget 9.100.000 kr., marked 401→400, "Gemt kl. 18.24" | PASS |
| Genoptagelse | Reload af siden genskaber præcis samme relevante tilstand | Efter reload: BK Frem, sæson 1/20, uge 1, samme spiller og ASI 46, 1/20 spillere, 9.100.000 kr. | PASS |
| Eksport | Faktisk JSON-download kan parses og afstemmes | Spilindstillinger: "Gemt", tidspunkt 27.12.2026 18.24.12, aktiv spilfil og intern reservekopi "Gyldig", intern versionshistorik 1 kopi. Eksport via knap; browserdownload fuldført og faktisk fil læst. 10/10 uafhængige feltkontroller, inkl. købstransaktion og fjernet spiller fra markedet | PASS |

Faktisk download: 295.270 bytes, backupformat dkmanager25-backup, version 1. SHA-256 67d0f5a8b98480414a0b31ade75d92122c7f24df723d0fa0a12103dfc1df3dc7. Råfil bevaret uændret, valideret med validate-export.py og export-validation.json.
Konsolkontrollen viste gentagne fejlmeddelelser fra cloudbrowserens extension (Error sending browser metadata to extension); de var ikke app-origin-fejl. Der blev ikke observeret app-origin fejl i de returnerede error/warn-meddelelser. Ikke en udtømmende konsolaudit.

## Vurdering og stop
Den nye kompilerede kandidats praktiske opstart, gemning, genindlæsning og eksport består. Ingen ny omfattende CI/karrieresimulation kørt; ingen import/geninstallation, offline- eller fysisk iOS/Android-verifikation i denne kontrol. Android-lint- og A10-balanceforbehold fra RV01 står ved magt. De 10 feltkontroller er afledte dokumentationskontroller, ikke 10 ekstra browsercases. Ingen AP3-implementering, main-merge, offentlig promotion eller ændring af deployment.
**STOP C er klar til særskilt samlet brugeraccept med dokumenterede forbehold; AP1+AP2 fortsat ikke frigivet.**

## Råarkiv
Privat DKManager25_AP0_STOP_C_practical_rawdata.zip, 31.147 bytes, 6 filposter; SHA-256 a91b660f3c892e1e463c668a3eefdab0632449be8763aa3f8f222c90c8a07a04. ZIP CRC og samtlige manifesthashes verificeret.
