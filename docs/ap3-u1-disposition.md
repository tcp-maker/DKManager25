# AP3-U1 — samlet udviklingsdisposition (arbejdskladde)

**Integrationsregel:** U1.1–U1.4 forbliver på udviklingsgrene. Ingen merge til main før én samlet afsluttende test og brugerens samlede godkendelse.

## U1.1 — Opstilling og trupsikkerhed
Reduceret opstilling ned til fire spillere, styrkehandicap og advarsler. PR #100 er kladde.

## U1.2 — AI-trupper og kampstyrke
AI-startellever, dynamisk kampstyrke, udvikling, aldring og deterministisk trupfornyelse. PR #101 er kladde. Kendte afgrænsninger: AI-transfers, skader og fuld AI-mod-AI-kampmotor er ikke implementeret.

## U1.3 — Indtægter (udviklingskladde)
Eksisterende mekanik: divisionsafhængige medieindtægter, sponsorindtægter, billetsalg kun på hjemmebane, 11 hjemme-/11 udekampe, pokalindtægter. Eksisterende tests i `src/data/economyBalance.test.ts` dækker bl.a. divisionssatser og ugentlig bogføring.

**Før kodeændringer:** Fastlæg om U1.3 skal ændre satser eller alene kontrollere korrekt beregning, visning og økonomisk balance. Ingen nye beløb indføres uden godkendt økonomisk specifikation. Relevante filer: `src/lib/economy.ts`, `src/lib/economyPreview.ts`, `src/data/economyBalance.test.ts`.

## U1.4 — Investeringer (udviklingskladde)
Undersøg eksisterende stadion-, trænings-, medicin- og akademiinvesteringer; købspris, vedligeholdelse, værditilvækst, lånebegrænsninger, likviditet og økonomisk effekt. Ingen satsændringer uden godkendt specifikation.

## Afsluttende fællestest
Én samlet CI-/regressionstest af U1.1–U1.4, inklusive opstilling ↔ AI-kampstyrke ↔ økonomi ↔ investeringer, og derpå samlet godkendelse før integration.
