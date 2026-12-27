# AP3-U2 — Samlet kvalitetssikringsrapport (24. december 2026)

Status: **Automatisk CI bestået; samlet økonomisk accept endnu ikke opfyldt.** PR #104 forbliver draft og må ikke merges uden særskilt brugergodkendelse.

## Verificeret automatisk testresultat
Commit: `e53ba3788a9bcd2d3431699d6c9f9e7b3db4d276`.

| Workflow | Beståede jobs | Fejl |
|---|---:|---:|
| CI #215 (build + seks AP2-karriereshards) | 7 | 0 |
| Android Debug APK #205 | 1 | 0 |
| AP3-U1 Five-stage verification #37 (fem hovedkontroller + seks lange karriereshards) | 11 | 0 |
| **I alt** | **19** | **0** |

Resultatet dokumenterer, at alle de aktuelle automatiske jobs er bestået. Det er **ikke** i sig selv bevis for fuld dækning af AP3-U2's balancekrav.

## Dokumenteret kode- og regnskabskontrol
- Stadionudvidelse: 1.000 kr./plads; reduktion: 100 kr./plads uden tilbagebetaling; mindst 500 pladser.
- Ved reduktion nedskrives stadionbogværdi forholdsmæssigt, og ombygningsprisen trækkes særskilt fra kontanterne. Den tidligere rehydrering, der kunne genskabe en nedskrevet bogværdi, er rettet.
- En regressionskontrol tester kontanter, bogværdi, egenkapital, låneramme, transaktionshistorik og gem/genindlæs efter reduktion.
- En tværgående test sammenholder sponsor-, medie-, billet- og driftsprognoser før og efter stadionvalg for fire divisioner, begge retninger og fem trin.
- En 5/10/20-sæsoners test kontrollerer kun lineære fremskrivninger af et uændret ugentligt økonomisk udgangspunkt. Den er eksplicit **ikke** en dynamisk karrieresimulation.

## Åbne acceptpunkter
1. **U2.4 — dynamisk sammenligning:** Dokumentér særskilte 5-, 10- og 20-sæsoners karriereforløb med relevante stadionstrategier (uændret, udbygning og reduktion), fordelt på divisioner, med faktisk indtægts-, drifts-, gælds-, egenkapital- og insolvensudvikling. Sammenlign samme seeds/forudsætninger.
2. **U2.1/U2.2 — balance:** Dokumentér sponsor- og medieøkonomiens niveau og følsomhed på tværs af divisioner, fanantal, stadionstørrelser og oprykning/nedrykning. Beståede funktionsassertioner erstatter ikke økonomisk balancevurdering.
3. **U2.3 — stadion:** Dokumentér økonomisk tilbagebetalingstid og rimelighed af reduktions-/udvidelsesvalg over flere sæsoner; skeln mellem forecast og realiseret kontantstrøm.
4. **Samlet accept:** Registrér målte scenarieresultater, vurder eventuelle justeringer, kør én samlet regressionspakke, og indhent eksplicit godkendelse før integration på main.

## Foreløbig beslutning
**19/19 bestået for de nuværende jobs. AP3-U2 er ikke samlet færdigtestet eller godkendt.** Ingen integration på `main` før åbne acceptpunkter er dokumenteret og godkendt.
