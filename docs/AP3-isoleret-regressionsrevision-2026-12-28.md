# AP3 isoleret: regressionsrevision, 28.12.2026

**WIP / STOP A – ikke materiel accept.** Fra faktisk frigivet AP1+AP2 `abe7bcfeb117a8ce53e8a14dab8e3a7d2441b22a`, isoleret arbejdsgrundlag `d07c7691b47e08de87c8246ecbb0c03309113b45`. Nedenstående lokale kontrol er ikke GitHub CI (Node 24.24, genbrugte afhængigheder med lock-afvigelser, AP2CareerMatrix udeladt). Ingen `main`/release eller ændring af AP1/AP2.

## Revision og evidens
- Lokal regression: 272/289 → 273/289 → 277/289 → **288/289**, én fejl, nul springet over/afbrudt. 49 målrettede kontroller: 48 bestået, 1 fejlet. TypeScript src: exit 0. Den resterende test er `promotion.test.ts` – eksisterende sponsoroprykningskrav. Ingen undertrykkelse.
- Produktændringer afgrænset til tidligere besluttet trupgrænse 22, konsekvent UI-kampberettigelse/fejltekst, stadionprognose med 11 hjemme-/11 udekampe og finansieringsmangel. Naturlig kædedækning ved kickoff registreres som observation, ikke gennemført nye hårde gates/salgsforbud. V2 forbliver sammenligningsforsøg.
- Regressioner opdateret mod eksplicit godkendte **forsøgs**kontrakter: fire taktisk besatte kæder + minimum fire, D3-supportprofil (kun A/B-kandidat), A120/500 og særskilt pokaldrift, divisionskapaciteter 3000/1800/1000/500, variabel 500–2500 kapacitetsændring. Kontroller af historiske posteringer, faktisk ugeafregning, finansieringsbehov, kontantkasse, aktiver og faktisk spillerudvikling fastholdt. Ændrede testforventninger er ikke beslutninger om endelige tariffer.
- Rådata fra forrige status: 27/27 GT15 ZIP'er binært/hash/CRC verificeret mod GitHub. Tidligere legacy workflows 10/12 og 15/15, ikke isoleret AP3 evidens. Lokal stadiondiagnose 120/120 kriterieceller og 40 observationsceller ved to startkapaciteter, ikke formel karriereaccept.

## Åben materiel beslutning
D3 kandidat 35.000 sponsor, 80.000 medie, basisdrift 22.000; D2 28.000, 60.000, 28.000. Identiske øvrige forhold: oprykning sænker sponsor+medie−basisdrift 33.000/uge (726.000/sæson). AP2 D3 baseline sponsor18.000/medie45.000; slutvalg kræver eksplicit stillingtagen, jf. isoleret korrektionsspecifikation godkendt 27.12. Kun kandidatanalyse; ingen tarifsatser ændret i denne revision. Historisk sponsorstigningskrav beholdt rødt. Eventuel anden D3-støtteprofil skal vurderes på både laveste rækkes overlevelse og oprykningsincitament; ikke alene et grønt unit-testresultat.

## Videre
Separat D3-beslutning, én samlet preflight under låste Node/lock-afhængigheder (inkl. AP2 fuld matrix ved kumulativ port), derefter godkendt AP3 120-scenarie-design og rådatavalidering. Historisk manifest og referenceplan uændrede, V2 ikke normativ. Selvstændig AP3 STOP A før separat [AP0]+AP1:3. Ingen automatisk CI pr. delrettelse eller promotion.
