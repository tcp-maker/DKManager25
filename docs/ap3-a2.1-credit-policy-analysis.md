# AP3 A2.1 – kreditpolitik og krisestyring

Grundlag: run 51877410095, 20/20 PASS; run 51875379349, 36/36 teknisk PASS. Kilde: src/context/GameContext.tsx, takeLoan og ugeafregning, samt src/lib/economy.ts.

## Verificeret kildekodeadfærd
- takeLoan afviser konkurs, afsluttet karriere, manglende klub, gentaget lån samme uge og beløb uden for gældsrammen. Ingen direkte kontrol af bestyrelsens kriseniveau.
- Ugeafregning registrerer consecutiveCrisisWeeks, men anvender ikke denne tæller som selvstændigt indgreb i den undersøgte funktion.
- Negativ kassebeholdning uden registreret gæld medfører ikke direkte rente i forecast. Dette er ikke i sig selv bevis for en fejl.

## Fase 4 – forslag til kontrolleret sammenligning
K0: eksisterende kreditmodel (reference).
K1: særskilt registrering og prisfastsættelse af overtræk.
K2: betinget kreditadgang under krise, med mulighed for likviditetsgenopretning.
K3: kombination af K1 og K2.
Betegnelserne K0–K3 her er lokale kreditvarianter, ikke A0-krydstestnumre.

Hold division, seed, strategi og øvrige parametre konstante ved sammenligning. Mål negative uger, uger uden registreret gæld, rentebelastning, egenkapital, konkurs, genopretning, sluttrup og kapitalakkumulation. Undersøg utilsigtede konsekvenser. Satser og acceptgrænser er ikke godkendt. Implementér ikke ændret spilpolitik før beslutning; først isolerede kontroller og derefter relevante karrieresimulationer.

AP3 STOP; ingen main-integration.
