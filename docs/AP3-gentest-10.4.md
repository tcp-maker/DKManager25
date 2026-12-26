# AP3 – gentest 10.4 (diagnostisk)
 
**Hypotese:** Den hidtidige midlertidige A120-model har en afgrænsningsasymmetri: en realiseret ligahjemmekamp pålægges marginal omkostning over 500 tilskuere, mens en afsluttet pokalhjemmekamp med tilsvarende billetindtægt ikke pålægges samme marginale omkostning. Undersøg konsekvensen ved ensartet behandling. Det er ikke en beslutning om endelig tarif eller en bekræftet materiel rodårsag.

**Kontrolleret faktor:** kun den midlertidige marginale pokaldrift, 120 kr. × max(0, faktisk tilskuertal − 500), pr. afsluttet, endnu ikke afregnet pokalhjemmekamp. Ingen post ved udekamp, bye eller ingen afsluttet brugerkamp; præcis én post ved kvalificeret kamp (også nul). Liga- og pokalposter bevares separat. B1's ordinære I/E og B2's ordinære årsudgift bevares; faktisk kassebeholdning, B2-tæller og B3 afspejler den nye udgift. Den løbende forventning om ordinær ugentlig drift skal ikke indeholde engangsudgiften.

## Testtræ

- Teknisk kilde-/regnskabskontrol: TypeScript, eksisterende regressionskontroller, nye kontroller for beregning, eksponering, identitet, dobbeltpostering, likviditet, årsafstemning og uændrede B1/B2-formler. 224 forecast-celler i fire divisioner, 4 kontroller for allerede afregnet pokal, tidligere common500-probe inkl. B5.
- Fire matchede karriereforløb, 20 sæsoner hver, op til 440 ligaafregninger pr. forløb: cautious D0/D3 (Z4S3, GT10.3) og balanced D0/D3 (Z4, henholdsvis GT10.2/GT10.1). Alle fire med A120/5A, common500, udvidelsespolitik, positionsrekruttering, cost-reduction og seed ap3-r3r4-y3-validation-02. Managerprofiler og referencekapaciteter uændrede. Rå referencesignaturer og resultatvinduer i baseline JSON.
- Evidensport: samtlige fire rapporter og source-probe skal være teknisk gyldige. Afvigelser i økonomisk balance, manglende eksponering og evt. konkurs er særskilte materielle analyseudfald, ikke automatisk teknisk fejl.
- Efter kørsel: RV11 (sammenhold alle uge-/årsposter med rå evidens, kontroller eksponering og afstemning), rodårsagsanalyse af eventuelle nye ubalancer, sammenlign B1/B2/B3 på alle vinduer, særskilt de første 5/10 sæsoners likviditet, og sportslige følgeskift. Ingen godkendelse af AP3 alene på denne diagnostik.

## Start og sikkerhed

Forberedelsesgren prep/ap3-r4-cup-scope-diagnostics indeholder kun diagnostiske scripts, dokumentation, baseline og workflow. Kørsel kræver særskilt testgren test/ap3-r4-cup-scope-diagnostics OG push af scripts/ap3-r4-cup-scope-start.json. Ingen startmarkør i klargøringen. Runtime-modellen opstår kun i disposable CI-checkout; produktkilde, manifest og frosne acceptkriterier ændres ikke i commit. Ingen integration på main.

Klargøringskontrol: begge managerprofiler er lokalt patch-testet; 52/52 Node-kontroller bestået (37 eksisterende + 15 nye). Komplet TypeScript-kompilering og kildeprobe afventer CI, fordi de fulde projektdeps ikke er installeret i klargøringsmiljøet.
