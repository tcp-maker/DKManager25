# RV11 – uafhængig rådatavalidering af gentest 10.4

**Status: rådata afstemt inden for dokumenteret kontrolomfang.** CI 6/6 succes. Datakilde: [run 52010694217](https://github.com/tcp-maker/DKManager25/actions/runs/52010694217), commit `f626c9ceeb84997eb17b49653110fdc6f3a4986a`. Ingen ny simulation eller produktændring.

## Metode

Alle fem originale ZIP-artefakter er hashverificeret mod GitHub Actions' SHA256. Fire matchede tidligere rålogs, diagnostiske og udvidede rapporter er verificeret mod den låste baselinefil. Den separate Python-implementering genberegner uden import eller genkørsel af CI's JS-evaluator: hver liga- og pokalpost (gate, division, medie, operationsgrundbeløb, gebyr, pokalpræmie, venue, afregningsantal, cash delta), hele årsregnskabets kategorier og kontinuitet, B1 (I−E)/(I+E), B2 (slutkasse/ordinære udgifter i året) samt B3 (længste observerede negative ugerytme). Kildegrundlaget for satser er economy.ts og cupEconomy.ts ved forsøgets kildekode, samt det uændrede materialemanifest. B5 er genberegnet med sponsor, drift, billetindtægt og byggepris på de 80 statiske probe-celler. Fire lokalt manipulerede kontrolinput (pokalpost, årspost, ligagebyr, B2-udfald) afvist 4/4.

| Kontrol | Afstemt |
|---|---:|
| Originale ZIP-artefakter | 5/5 |
| Matchende referenceforløb, hashcheck | 4/4 |
| Årsregnskaber, aktuelle / referencer | 80/80 + 80/80 |
| Ligauger, aktuelle / referencer | 1.760/1.760 + 1.760/1.760 |
| Pokalkontroller (samme 1.760 uger, inkl. ingen kamp) | 1.760/1.760 |
| Faktiske pokalkampe / hjemmekampe / positive gebyrer | 165 / 90 / 89 |
| B1 / B2 / B3 | 16/16 / 16/16 / 4/4 |
| B5 påkrævede statiske celler | 60/60 (20 observationer) |
| Kædekontrakt/afviklingspar (sæsonåbninger) | 80/80 |
| Personalebeslutninger / stadionudvidelser | 80/80 / 50/50 |

Kildetestens 52 kontroltests, 224 forecast-celler, 4 allerede-afregnet-celler og 20 tidligere ligaceller er konstateret bestået i original log/JSON; ikke uafhængigt genkørt. Rapporterede gemme-/skrivetællinger 7.070/7.070 verificerede committed savepoints og 4/4 browserregressioner afstemt; ikke ny praktisk PWA-klienttest.

## Matchet regnskabsbro

| Forløb | Pokalgebyr, kr. | Ændring øvrigt netto, kr. | Ændring slutkasse, kr. | B2 S20 før → nu |
|---|---:|---:|---:|---:|
| Forsigtig D0 | 10.502.400 | 0 | -10.502.400 | 3,255140 → 2,579467 |
| Forsigtig D3 | 8.462.400 | 0 | -8.462.400 | 2,435491 → 1,940481 |
| Balanceret D0 | 13.752.000 | +4.223.300 | -9.528.700 | 1,177435 → 0,709957 |
| Balanceret D3 | 8.917.200 | +5.017.400 | -3.899.800 | 1,221390 → 0,936704 |

Sum af særskilt pokaldrift 41.634.000 kr., afstemt med ugeposter/årsregnskab. Pokalbilletter 58.792.500 og pokalpræmier 10.650.000 kr. Alle fire karrierer fulde 20 sæsoner, nul negative afregningsuger, nul slutgæld. De to forsigtige forløb har identiske ligaugeposter, identiske årsregnskabskategorier bortset fra pokaldrift og identiske registrerede sportslige sammenligningstal (wins/draws/losses, leaguePath, promotions, relegations, championships, cupTitles, finalDivision, stadium og fans). Dette understøtter en meget stærk afgrænset kausal sammenhæng på netop de to realiserede matchede stier. For de to balancerede forløb er øvrig netto og de sportslige stier ændret: den samlede likviditetseffekt er derfor ikke lig med den isolerede nye pokalpost.

Forsigtig D0 S20: ordinær udgift 15.543.600, øvre reservegrænse 46.630.800, slutkasse 40.094.200; tidligere 3.965.800 kr. over grænsen, nu 6.536.600 kr. under. B1-vinduer uændrede. **Tidlig følsomhed:** balanceret D3 S5 har B2=0,267802 (grænse 0,25), buffer 170.450 kr.; balanceret D0 S10 B2=0,301513, buffer 626.350 kr. Begge bestået, men robusthed ved andre seeds er ikke påvist.

## Afgrænsning og reproduktion

Ingen observerede afvigelser i auditens afgrænsede kontrolomfang. Dette er ikke dokumentation for samtlige uloggede kampbegivenheder, en selvstændig praktisk klienttest, nye AP3-acceptkørsler eller godkendelse af A120 som produkttarif. 1 matched diagnostisk seed, to divisioner, to managerprofiler. B5-proben er statisk liga-B5; pokaleksponering er dokumenteret i den dynamiske diagnostik. Ingen integration på main.

Originale GitHub-kilder:
- Gentest 10.4: probe 17936158848, cautious D0 17936217443, cautious D3 17935987902, balanced D0 17935658945, balanced D3 17936404227.
- Matchede referencer: GT10.3 run 51977177815 artifacts 17923098294 og 17923970818; GT10.2 run 51974175803 artifact 17921544171; GT10.1 run 51971847562 artifact 17921950323.
- Reference GT10.1 D3 anvendte oprindelig fradrag 500 uden særskilt foundingCapacity-felt; audit anvender dokumenteret referenceCapacity 500 for netop dette ældre schema.
- Reproducer via `python scripts/ap3-rv11-audit.py NEW_ZIP_DIR REFERENCE_DIR scripts/ap3-material-manifest-v1.json scripts/ap3-r4-cup-scope-baseline.json OUTPUT.json`. Se scriptets indledende filstruktur. Maskinlæsbare kontrolresultater: `docs/AP3-RV11-results.json`.

Næste trin: konsolideret rodårsagsanalyse (topdesignets afgrænsning og R3×R4-samspil) og vurdering af næste samlede AP3-test uden at ændre frosne krav.
