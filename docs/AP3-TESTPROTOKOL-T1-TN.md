# AP3 – Testprotokol T1–Tn
Version 1.0 · 2026-12-25 · status: planlagt, ikke eksekveret

## Formål
Skeln mellem teknisk korrekt simulation og acceptabel spilbalance. Ingen ændringer på main før samlet godkendelse. Alle fund spores til P1–Pn.

## Fælles resultatkategorier
- PASS: alle på forhånd fastlagte kriterier bestået, med log og commit-SHA.
- FAIL: mindst ét obligatorisk kriterium fejlet.
- WARN: gyldigt simulationsudfald, men kræver faglig balancevurdering.
- NOT_RUN: ikke udført.
- BLOCKED: kan ikke køres, fordi forudsætning mangler.

## Testtrin
| ID | Emne | Acceptkriterier | Omfang | Status |
| --- | --- | --- | --- | --- |
| T1 | Diagnoseklassifikation | Gyldig log med én slutpost accepteres; ugyldig/manglende/flere slutposter afvises; kritisk trupsituation giver fejl; konkurs registreres særskilt | Syntetiske og kendte logs | NOT_RUN |
| T2 | Rekruttering | Reelle transferhandlinger; manglende køb forklares med budget, marked, position eller begrænsning; ingen gratis spillere eller penge | 4 strategier × 4 divisioner, målrettede grænsetilfælde | NOT_RUN |
| T3 | Sæsonskifte | Før-/eftertrup, pensionering, kontrakter og spilleradgang logges; lovligt sæsonskifte må ikke skjule fastlåst karriere | 1, 5, 10, 20 sæsoner, udvalgte seeds | NOT_RUN |
| T4 | Likviditet | Regnskabsidentitet, låne-/gældsafstemning, konkursregler og pengestrømme stemmer; negativ saldo flagges til balancevurdering | Konservative og aggressive økonomiscenarier | NOT_RUN |
| T5 | Strategibalance | Forskelle i trupper, lønninger, kontanter og konkurser forklares; ekstreme udfald vurderes og dokumenteres | 4 strategier × 4 divisioner | NOT_RUN |
| T6 | Regression | Eksisterende CI, gemning, kampberettigelse, transfer- og økonomiregler består | Berørte enheds- og integrationstests | NOT_RUN |
| T7 | Integration | Kombinationen af rekruttering, sæsonskifte og økonomi fungerer uden nye kritiske fund | 5 sæsoner, alle relevante strategier/divisioner | NOT_RUN |
| T8 | Stresstest | 5/10/20 sæsoner gennemføres eller får korrekt klassificeret terminalt udfald; kritiske observationer rapporteres separat fra teknisk PASS | 3 strategier × 4 divisioner × 3 horisonter = 36 kørsler; yderligere balancedYouth efter behov | NOT_RUN |
| T9 | Slutrevision | Samlet sporbar P1–Pn-liste, teknisk score, balancevurdering, resterende risici og brugerens godkendelse | Hele AP3 | NOT_RUN |
| Tn | Ny regression | Nyopdaget fejl får reproduktion, årsag, målrettet rettelse, negativ test og regression | Efter fund | NOT_RUN |

## Stopregler
1. T1 skal bestås, før dens klassifikation anvendes som kvalitetsgate.
2. Ved FAIL: gem log, seed, division, strategi, horisont, commit-SHA og problem-ID. Udbedr rodårsag på udviklingsgren.
3. Ved WARN: fortsæt kun når observationen er kategoriseret; må ikke tælles som ubetinget balance-PASS.
4. Kør hurtige tests før dyre karrierestresstests.
5. Ingen merge til main uden samlet T9-rapport og eksplicit brugeraccept.

## Kendte risici i første diagnosekontrol
- T1 er endnu ikke kørt i GitHub Actions.
- Markeds- og truptal i økonomiske checkpoints skal valideres mod faktisk logskema, før P2-kontrollen kan anses som dækkende.
- Sluttrup efter sidste sæsonafregning og trup før sidste kamp må ikke sammenblandes.
- 46/46 tidligere grønne jobs dokumenterer ikke godkendelse af denne nye kontrol.

## Dokumentationsskema for hver kørsel
Test-ID | dato | branch | commit | seed | division | strategi | horisont | forventet | faktisk | PASS/FAIL/WARN/BLOCKED | log-URL | problem-ID | rodårsag | rettelse | gentest
