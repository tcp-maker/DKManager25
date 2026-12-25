# AP3 E2 – flerproblemanalyse og beslutningsgrundlag
Dato: 2026-12-25. Status: analyse, ikke endelig T2-godkendelse.

## Dokumenteret evidens
- GitHub Actions 51797591681: T1 PASS, T2 FAIL på oprindelig klassifikation.
- GitHub Actions 51798303659: T1 PASS, T2 workflow PASS med to WARN.
- T2 5 sæsoner, FC København, cautious: status=partial, season=6, players=0, cash=25.113.250 kr.
- Resultatet er taget efter afsluttende afregning/pensionering, ikke efter ny rekrutteringsrunde.
- I scripts/economy-stress.ts er cautious target=11, balanced target=13 og balancedYouth target=14. Youth-genopfyldning anvendes kun på balanced/balancedYouth.
- Den eksisterende before-fill/after-fill logging er betinget af division===3; T2-kørslen i division 0 mangler derfor direkte bevis for rekrutteringsudfald ved næste sæsonstart.

## Problemmatrix (hypoteser må ikke kaldes verificerede fejl)
| ID | Hypotese | Evidens | Vurdering | Nødvendig kontrol |
|---|---|---|---|---|
| P1 | Spillertrup svinder ved sæsonafslutning | 0 spillere efter 5 sæsoner | Bekræftet observation, ikke nødvendigvis gameplay-fejl | før/efter afregning, antal pensionerede, næste sæson |
| P2 | Rekruttering fejler trods midler | Købbart marked ved checkpoint | Uafklaret: checkpoint efter afregning | after-fill, køb accepteret/afvist, stillinger, marked |
| P3 | Likviditet/gæld forhindrer køb | 25,1 mio. kontanter | Kontantmangel ikke påvist; andre begrænsninger mulige | reserve, købskrav, lønprognose, gæld |
| P4 | Pensionering ved sæsonskifte | handleNextWeek kan fjerne spillere | Mulig rodårsag | mål spiller-ID før/efter afregning |
| P5 | Testgate forveksler tidspunkt med fejl | Første T2 kritisk; efter rettelse WARN | Rettet for dette symptom | gentest og negativ kontrol |
| P6 | Forsigtig strategi har for lav reserve | target 11 og ingen ungdomsbuffer | Plausibel testmanager-svaghed | sammenlign cautious/balanced med ens seeds |
| P7 | Rettelser skaber bivirkninger | Ingen regression dokumenteret | Uafklaret | regression efter hver samlet ændringsgruppe |
| P8 | Diagnostisk blindvinkel i division 0 | rosterAudit kun når division===3 | Bekræftet observabilitetsmangel | aktivér samme tidsstemplede snapshots for alle divisioner |
| P9 | Kort test slutter lige efter pensionering | season=6 ved 5-års partial | Bekræftet målepunkt; ikke spilfejl | efterfølgende rekrutteringsvindue / kontrolleret ekstra sæson |

## Beslutning
T1 PASS. T2 teknisk PASS med WARN, men faglig accept HOLD. T3 må ikke markeres bestået.
Næste målrettede ændring: diagnostiske før/efter-snapshots på alle divisioner, særskilt rekrutteringsresultat og pensioneringstal. Derefter T2-gentest og E2 revurdering. Ingen gameplay-balanceændringer, før årsag er verificeret. Ingen merge til main.
