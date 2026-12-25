# AP3 H1 — næste testpakke, klargøring v1.1
Status: SPECIFIKATION KLAR; IMPLEMENTERING OG KØRSEL AFVENTER. Kun QA-grenen.
Baseline: H1 R1 storage qualification run 51845237204 (3/3 PASS), commit 64f627c7. Denne kvalifikation er ikke endelig H1-GO.

## Ufravigelig testdisciplin
- Frys forventninger og testdata før kørsel. Registrer kode-SHA, test-SHA, seed, faktisk og forventet resultat.
- Kør alle deltests uafhængigt; én fejl stopper ikke de øvrige målinger. STOP/GO først efter samlet logkontrol.
- Kontroller både den persistente aktive gemning og eksakt identitet ved genindlæsning. Kvoteafvisning alene er ikke datatab.
- Brug gyldige, kodede gemninger til kvote- og historikscenarier. Indsæt ikke ugyldig historik som testfyld.
- Ændr ikke produktionskode eller main som del af testklargøringen.

## H1-T4: Afbrudt/fejlet skrivning
1. Simulér fejl i backup-skrivning; aktiv gemning skal stadig lykkes og være identisk.
2. Simulér kvotefejl i første aktive skrivning; historik fjernes, ny skrivning lykkes, aktiv gemning er identisk.
3. Simulér kvotefejl efter historikoprydning; backup fjernes, aktiv skrivning lykkes.
4. Simulér permanent kvotefejl; skrivningen skal fejle eksplicit, og den tidligere aktive gemning skal fortsat være læsbar og identisk. Ingen tavs succes.
5. Simulér ugyldig aktiv gemning med gyldig backup; korrekt registrering og eksplicit gendannelse.

## H1-T5: Grænser og genindlæsning
- Test under, på og over den beregnede 5 MiB-grænse (simuleret UTF-16-forbrug).
- Kontroller sekvensen save -> load -> save -> load og sletning/rotation af højst tre historiesnapshots.
- Kontroller både lille og stor kodet tilstand; beregn den nødvendige plads efter oprydning før kvotetesten.
- Alle scenarier måles med før/efter-byteforbrug, afviste skrivninger og beholdte nøgler.

## H1-T6: Langtidskontrol
- Kør reproducerbare 5/10/20-sæsoners scenarier i 4 divisioner × 3 strategier (36 scenarier).
- Efter hver relevant gemning: genindlæs og sammenlign aktuel tilstand, registrer lagerforbrug og eventuelle genforsøg.
- Brug tidligere 36/36-kørsel kun som reference; den erstatter ikke de nye lagringsassertions.

## Accept og gate
- PASS kun når alle implementerede obligatoriske H1-T4/T5/T6-scenarier er kørt, bestået og logget.
- STOP ved datatab, forkert gemt tilstand, manglende fejlrapportering, ufuldstændig matrix eller manglende evidens.
- Test-af-test: indfør mindst én kontrolleret negativ fixture, som SKAL udløse FAIL, uden at ændre produktionskode.
- H1 endelig GO kan først vurderes efter samlet H1-evidens og kontrol af T1–T6.
- H2 og integration på main er blokeret indtil de relevante gates og brugerens samlede godkendelse.
