# AP3 – Supermilepæl X: materiel analyse

Kilde: https://github.com/tcp-maker/DKManager25/actions/runs/51875379349, revision 29ac6b3754d65ed3e721afcb42570c09d51f8e54. Alle 36 joblogs gennemgået. 36/36 teknisk bestået, 15.840 uger. Historisk 320 beståede og 36 fejlede job/kontroller (ikke uafhængige tests).

| Indikator | Antal |
|---|---:|
| Slutbeholdning >100 mio. | 25/36 |
| Negativ likviditet uden lånegæld | 12/36 |
| Negativ likviditet >22 sammenhængende uger | 12/36 |
| Sluttrup <11 | 6/36 |

Indikatorer er foreløbige, ikke materielle acceptkriterier. 3229 negative likviditetsuger, 558 uden lånegæld, 56 med negativ egenkapital, 0 konkursuger. Alle negative likviditetsuger tilhører aggressiv strategi. Alle seks små sluttrupper tilhører balanceret strategi i division 0 og 2. 108 primære kvoteafvisninger. Sluttrup er ikke nødvendigvis kamptrup. Kassebeholdning er ikke egenkapital.

## Næste udviklingsspecifikation
1. A2: isolér negativ likviditet, renteberegning, låneadgang og bestyrelsens faktiske håndhævelse. Afklar ønsket kreditpolitik før ændring.
2. A1: opdel akkumulation i indtægter, udgifter, transfer og investeringer; mål pr. sæson og division, ikke kun slutbeholdning.
3. A3: mål før kamp og efter sæsonskifte særskilt; kontrollér positionsdækning og tilgængelige økonomisk realistiske spillere.
4. A4: verificér uafhængig in-memory tilstand mod persisted tilstand ved kvoteafvisning.
5. A0: kontrollerede krydstests efter isoleret diagnose og godkendte materielle kriterier.

Ingen spilregelændring eller integration på main. AP3 selvstændig første godkendelse før kumulativ AP0-udgivelsesproces. Efterfølgende AP1, AP1+AP2, AP1+AP2+AP3 verificeres og udgives særskilt efter godkendelse.
