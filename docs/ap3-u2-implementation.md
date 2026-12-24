# AP3-U2 — Implementeringsplan (v1.2)

Status: Udvikling på feature/ap3-u2-stadium-economy. Ikke godkendt til main.

## Vedtagne produktkrav
- Nye spil: Superliga 3.000, 1. division 1.800, 2. division 1.000, 3. division 500 stadionpladser.
- Stadionkapacitet følger klubben ved divisionsskift; ingen automatisk ombygning.
- Udbygning og reduktion kan vælges i trin på 500, 1.000, 1.500, 2.000 eller 2.500 pladser.
- Udbygning: 1.000 kr. pr. plads; reduktion: 100 kr. pr. plads; mindst 500 pladser.
- Ingen kontant godtgørelse ved reduktion. Reduktion skal nedskrive relevante anlægsaktiver og må ikke skabe kunstig egenkapital.
- Eksisterende gemninger og historiske transaktioner må ikke ændres bagudrettet.

## Kodeberøringspunkter
1. src/context/GameContext.tsx: startkapacitet, ændringshandling og persistence; bevar legacy-save.
2. src/lib/economy.ts: pris/kapacitetsregler, stadium book value og regnskab.
3. src/lib/economyPreview.ts: fælles prognose for valgt størrelse og retning.
4. src/components/StadiumView.tsx: vælg retning og pladser; pris, forventet netto og bekræftelse.
5. src/data/economyBalance.test.ts og stadiumEconomy.test.ts: opdater gamle antagelser om ens 3.000 pladser og 2.500-plads-trin.
6. scripts/economy-stress.ts: 5/10/20-sæsoners sammenligning og regressionskontrol.

## Risici og designvalg før endelig kodning
- Gamle gemninger uden stadionbogværdi anvender den historiske 3.000-plads-model; nye spil skal få en særskilt startværdi, ikke en negativ opgraderingsværdi.
- Stadionreduktion kræver dokumenteret aktivnedskrivning. Nedskrivningen er ikke en kontant udgift; ombygning er en kontant udgift. Regnskab og låneramme skal stemme.
- Eksisterende stadion-tests forventer 2.500-plads-opgraderinger til 2,5 mio.; de må ikke bare fjernes, men skal omskrives til både kompatibilitet og nye valgmuligheder.
- Sponsorformlens tilskuerled og driftsomkostning ændres af startkapacitet; sammenlign derfor netto, ikke kun billetomsætning.

## Gate før merge
Samlet test og CI; dokumenteret balanceanalyse for 5, 10 og 20 sæsoner; eksplicit brugergodkendelse. Ingen automatisk integration på main.

## Kvalitetskontrol 24. december 2026 – testkørsel #6
- GitHub viste 31/31 grønne jobs, men gennemgang af simulatorlogs viste 6/12 reelt fuldførte dynamiske karrierer og 6/12 blokerede karrierer. Grøn workflow-status er derfor ikke lig med godkendt økonomisk stresstest.
- Alle tre stadionstrategier (hold, expand, adapt) i både 2. og 3. division blokerede i sæson 7, uge 1 på grund af utilstrækkelig trup og økonomi. Næstved BK: 10 spillere, kasse 87.650 kr.; FC Helsingør: 9 spillere, kasse −5.815.550 kr.
- Årsag til falsk grøn status: simulatorens exitkode blev ikke videreført gennem pipen til tee; grep kontrollerede blot forekomst af resultat og økonomisk checkpoint. Workflow er skærpet med pipefail, krav om status=complete og afvisning af rosterBlock.
- Flere gennemførte 20-sæsoners tests viser gentagne QuotaExceededError for sikkerhedskopi i simuleret 5 MiB-lager; kræver særskilt vurdering af lagring og datahistorik. Enkelte slutcheckpoints viser trupstørrelse under 11, selv om simulationen meldte complete; dette skal også undersøges.
- **Åbne punkter før godkendelse:** 1) dokumenter økonomiske årsager til trupsammenbrud og realistiske modforanstaltninger; 2) undersøg lagerkvote og trupintegritet; 3) gentag fulde 5/10/20-sæsoners tests; 4) samlet kvalitetsvurdering og eksplicit brugergodkendelse. Ingen merge på main.
- Foreløbig kvalitetsvurdering: +4,0/10. Dette er ikke en godkendelse af AP3-U2.
