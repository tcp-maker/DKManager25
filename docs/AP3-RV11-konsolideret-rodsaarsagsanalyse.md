# AP3 – konsolideret rodårsagsanalyse efter RV11, revision 1.0

**Afgrænsning:** Trin 2/4 (undertest 10 incl. gentest 10.1–10.4) er diagnostisk afsluttet for de fire matchede forsigtige/balancerede D0/D3-forløb. Ingen ny test eller produktændring i denne analyse. Kilder: [konsolidering UT1–9](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8092518335), [RV6, trin 1/4](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8096682156), [RV7](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8097085321), [RV8](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8097415582), [RV9](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8097800698), [RV10](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8098360379), [RV11](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8103850534), maskinlæsbare `docs/AP3-RV11-results.json`. [Bindende krav og plan](https://github.com/tcp-maker/DKManager25/issues/106#issuecomment-8090497883).

## 1. Rodårsagsstruktur

| R / kryds | Status efter RV11 | Evidens og afgrænsning |
|---|---|---|
| R1 / H1 | Tidligere teknisk verificeret; kandidatens praktiske klienttest udestår | RV11 7.070 rapporterede primærcommits verificeret i rå tællinger; 4 browserregressioner. Ingen ny fysisk PWA-test. |
| R2 / H2 | Historiske testmanager-/testkontraktproblemer afgrænset; ikke ny R | Positionsblind målantal-guard og forkert antagelse om naturligt XI; tidligere 16/16 historiske scenarier reproduceret og korrigeret. R2×R3: koncentreret pensionering/trupøkonomi. RV11 4/4 komplette, min.11 startende, ingen naturlige gap-uger; 80 åbningspar, alle fire taktiske kæder incl. GK. Bevar faktisk regel 4–11, minimum én pr. GK/DF/MF/FW; naturlig rolle er ikke et hard-krav. |
| R3 / H3 | Positiv diagnostisk D0/D3-verifikation, ikke lukket for alle divisioner/profiler | B1 16/16, B2 16/16, B3 4/4. R3: akkumuleret reserve er beholdning, ikke blot driftsmargin; finansielle og sportslige følgevirkninger afhænger af manageradfærd. |
| R4 / H4 (U2.3) | Strukturel afgrænsning verificeret i forsøgsmodel | Oprindelig B5 20/60; midlertidigt A120 60/60 statiske ligakrav. Gentest 10.2 fjernede startkapacitetsafhængigt fradrag; gentest 10.4 fjernede liga/pokal-asymmetrien i den diagnostiske marginalomkostning. |
| R2×R3×R4 | Virkninger og samspil dokumenteret, robusthed åben | Trup-/personalevalg, udbygningsrækkefølge og løbende påvirkning af kasse, sport og stadion. Ingen ny R5. |

To strukturelle afgrænsninger under eksisterende R4×R3: 1) samme aktuelle gate må i forsøget ikke behandles forskelligt pga. historisk startkapacitet (fælles fradrag 500); 2) samme marginale hjemmegates behandles på samme måde ved liga og faktisk afviklet pokal. Det præcise eksperimentelle 120 kr/ekstra gate er stadig en hypotese, ikke en godkendt produkttarif. Pokalindtægt og pokaldrift er reelle ikke-ordinære poster: med i faktisk kasse, ikke i nævneren for B1/B2. Ingen tvungen investering for at opnå reserveforhold.

## 2. Uafhængigt afstemt regnskabsbro

For ændringer relativt til matchede referencer: ΔK = ΔI − ΔE_øvrig − ny pokaldrift. Positive ΔE betyder højere øvrige udgifter. Beløb i kr.

| Forløb | Δ øvrige indtægter | Δ øvrige udgifter | Ny pokaldrift | Δ slutkasse |
|---|---:|---:|---:|---:|
| cautious-d0 | 0 | 0 | 10502400 | -10502400 |
| cautious-d3 | 0 | 0 | 8462400 | -8462400 |
| balanced-d0 | -9418500 | -13641800 | 13752000 | -9528700 |
| balanced-d3 | 16943000 | 11925600 | 8917200 | -3899800 |
| Sum (matchede cases, ikke populationsestimat) | 7.524.500 | -1.716.200 | 41.634.000 | -32.393.300 |

Kontantbeholdning i summen falder 138.688.000 → 106.294.700 kr. Begge forsigtige forløb har identiske øvrige årsregnskaber, 440/440 ligaugeposter og registrerede sportslige sammenligningstal hver. B1 er identisk i alle deres vinduer. Det er en stærk, afgrænset kausal virkning af ændret omkostningsomfang på de realiserede stier. I balanceret D0/D3 er residualnetto +4.223.300/+5.017.400 og sportslig sti ændret (point/kamp -0,0727/+0,1364). Effekten består derfor af direkte omkostning og dynamisk følgevirkning; må ikke fremskrives som en konstant effekt på alle klubber.

Forsigtig D0 S20 B2 3,255140 → 2,579467; før 3.965.800 over maksimum, nu 6.536.600 under maksimum. Samtlige 36 aktuelle B1/B2/B3-kontroller PASS. B5 statisk 60/60 PASS. Ingen negative afregningsuger. Den laveste relative reserve blandt checkpointene er balanceret D3 S5 0,267802 (170.450 kr. over nedre krav), efterfulgt af balanceret D0 S10 0,301513 (626.350 kr. over nedre krav). Det er observeret følsomhed, ikke FAIL. S5-buffere kan ikke generaliseres til andre seeds eller gennem andre managerbeslutninger.

## 3. Sporbarhed og forbedringspotentiale

Bevar den godkendte rækkefølge U/R/P/H → U×R, U×P, R×P → U×R×P → H-kryds → U×R×P×H → særskilt accept. Relevante konkrete spor:
- U1.1/U1.2 × R2 × P1/P2/P4/P5/P6/P9 × H2/H5: 4–11, alle fire kæder; min. 14 AI-trup / XI som særskilt krav; pensions- og rekrutteringsobservationer bevares.
- U1.3/U2.1/U2.2 × R3 × P3/P7 × H3/H5: sponsor/medie, pokalfordeling, realiserede ledgers, B1/B2/B3; eksisterende D3/D2 medieinversion og evt. transparent støttemekanisme stadig et uafgjort forbedrings-/designspørgsmål, ikke ny sats.
- U1.4/U2.3/U2.4 × R3/R4 × P3/P7 × H3/H4/H5: B5 og faktisk stadionhold/expand/adapt; testmanagerens frivillige personale- og investeringsvalg må ikke forveksles med nye gameplay-regler.
- U×R1×P7×H1/H5; P8 observabilitet, P10 og H5/H6 tværgående. P1–P10 teknisk bestået på tidligere SHA 156/156-jobkandidat; det er ikke automatisk PASS ved ny produktrevision. Praktisk klientdækning udestår.
- O/B4: lønandel, transfer-/trupbalance og alderskurve videreføres; observationer registreres uden at ændre beståelsesgrænser. Aggressive B1/B2 er observationer, B3 ≤44 bindende.

RV-register: RV1–9 126 gennemgåede karrieredatasæt; RV10 +2, RV11 +4 = 132 i 11 valideringsgrupper. 108 datasæt har dokumenteret særskilt genberegning/årsagskontrol (RV2–11, inkl. de dokumenterede blokeringer). Datasæt er ikke uafhængige samples; referencegenbrug tælles ikke igen.

## 4. Anbefalet næste handling (forslag til trin 3/4, ikke startet eller klargjort teknisk)

Der er ikke belæg for endnu en isoleret tarif-/loftjustering på de fire beståede cases. Anbefaling: bred efterprøvning af den samlede diagnostiske model før produktbeslutning og frosne acceptkørsler.

Første blok (arbejdstitel gentest 10.5): samme diagnostiske seed `ap3-r3r4-y3-validation-02`, 5A/A120=120, common500, samme frivillige managerprofiler og beskyttede kriterier. Dæk de otte manglende kombinationer: D1/D2 × forsigtig/balanceret (4), D0–D3 × aggressiv (4). For aggressive bevares tidligere Y3-managermetode og præcis dokumenteret stadion-/recovery-politik; eksisterende 10.4-prep kan ikke blot anvendes på aggressiv. Isoler cup-scope med liga-only-common500 kontrol med identisk profil, seed og øvrige faktorer; op til otte nye kontrolforløb, og genbrug kun eksisterende rålog hvis hele identiteten og modelvarianten kan dokumenteres. Maks 16 × 20 sæsoner (320; gyldig tidlig aggressiv konkurs særskilt klassificeret). Hvis en celle ikke kan sammenlignes korrekt, STOP ved klargøring frem for at ændre profilen uoplyst. Forsigtig/balanceret B1/B2/B3 frosset; aggressiv B3 ≤44 og lovlig terminaltilstand, B1/B2 observationer. R1/R2, ugentlige/årlige posteringer, faktisk cup/league/stadion-eksponering, tidlig reserve, sport og O bevares. RV12 efter kørsel. Ingen brug af godkendte holdout-seeds.

Ved godkendte resultater: ny uafhængig diagnostisk seed på alle 4 divisioner × 3 profiler = 12 kandidatforløb (240 sæsoner), kontrolmatrix hvis relevant og forhåndsdefineret, derefter særskilt produktbeslutning. Er dette trin vellykket, kan en faktisk isoleret AP3-produktkandidat specificeres, implementeres og godkendes til accepttest – ikke med tilbagevirkende kraft kalde diagnostic PASS for produktgodkendelse.

Frosne acceptmatricer stadig 0/120 nye forløb gennemført i den godkendte acceptsekvens (diagnostiske seeds er ikke accept-seeds), økonomi 36, stadion 36, H5 36, selvstændig P10 12. Stage 1 oprindelig B5 20/60, ny diagnostisk B5 60/60, men ny produktkandidat skal selv bestå alle individuelle kontroller og de relevante krydskrav. Ingen automatisk integration på main eller AP0. AP0 er den overliggende styrings- og integrationsramme for AP1–AP12 fra start. Udgivelse efter brugerens bindende rækkefølge: AP1, AP1+AP2, AP1+AP2+AP3; senere AP efter separate individuelle acceptporte.

**Beslutningspunkt:** godkend ovenstående første blok til separat klargøring og eksplicit start, eller bevar status. Ingen ændring af satser, produktfiler eller acceptmanifest.
