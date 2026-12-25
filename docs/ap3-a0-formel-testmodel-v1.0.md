# Testmodel A1.0
Versionsbetegnelse: A1.0. A0 er analyseoverligger; A1 er fortsat det individuelle afvigelsesområde formueakkumulation.
Status: godkendt metode, gældende fra næste nye testserie. Eksisterende kørsler afsluttes på deres oprindelige grundlag; evidens kan genbruges efter kriterieverifikation.
## 1. Struktur
A1 formueakkumulation; A2 likviditet; A3 trupbalance; A4 lagring. Parallelle, isolerede testforløb med separat evidens, fixtures, seed, revision, forventet resultat og acceptkriterier. A0 er tværgående overligger.
## 2. Individuel testsløjfe
Specificér → isoleret A(n)-test → konsolider → analysér → diagnosticér → eventuel rettelse → isoleret gentest → verificér 100 % beståelse. Gentag ved fejl. Skeln teknisk beståelse fra materiel balanceaccept. Uafsluttede tests er ikke bestået.
## 3. Krydstest
K1 A1×A2; K2 A1×A3; K3 A1×A4; K4 A2×A3; K5 A2×A4; K6 A3×A4. Derefter fire tredobbelte kombinationer og én samlet firedobbelt. Verificerende krydstest kræver 100 % beståelse af deltagende kilder på relevant revision; tilsvarende gate mellem niveauer. Diagnostiske krydstests må bruges før gate til fejlfinding, men tæller ikke som godkendelse. Hypoteser, kontrollerede variable, varierede seeds og acceptkrav fastlægges før kørsel. Redundante kombinationer kan fravælges med begrundelse, ikke som implicit PASS.
## 4. Konsolidering
Rapportér gennemført og bestået separat, individuelle og samlede resultater, afvigelser, årsager, konsekvenser, regression og STOP/GO. A0 afsluttes først når relevante afvigelser er afklaret og accepteret. H1–H6 og P1–P10 bevarer egne krav. Ingen main-integration før samlet AP3-godkendelse.
## 5. Implementeringsstatus
A2-D1 instrumenteret i 708af8d8. A1/A3/A4 isolerede tests og krydstestimplementering udestår. Materielle acceptgrænser udestår. Denne version formaliserer metoden, ikke en implementeret testmotor eller bestået testserie.

## 6. HΣ – godkendt udvidelse
A0 og HΣ (samlet hovedtest og systemverifikation, H1–H6 og eventuelle Hn) er ligeværdige overliggere. Begge følger parallelle isolerede tests, analyse, rettelse, gentest og 100 % beståelse før verificerende krydstest. A0 × HΣ verificerer relevante tværgående afhængigheder. Diagnostiske krydstests må anvendes før adgangskravet, men tæller ikke som accept. Samlet STOP/GO kræver begge spor og relevante tværgående tests godkendt. Ingen main-integration før samlet AP3-godkendelse. Teknisk implementering udestår delvist.
