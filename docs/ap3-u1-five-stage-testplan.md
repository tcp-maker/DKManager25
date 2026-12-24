# AP3-U1 — femtrins-testplan og referencebilag

Status: Testplan, ikke godkendelse. Kode må ikke integreres på main før alle fem trin er dokumenteret og samlet godkendt.

## Trin 1 — U1.1: opstilling og styrkehandicap
Kontroller 4, 7, 8, 10 og 11 spillere; afvis færre end fire; advarselsgrænser; konsekvent styrkehandicap; ingen utilsigtede ændringer i kampafvikling. Registrer testkommando, antal tests, bestået/fejlet, commit og afvigelser.

## Trin 2 — U1.2: AI-trupper og spillerudvikling
Kontroller AI-trupper på mindst 14 spillere, start-XI, fravær af solgte spillere, deterministisk styrke, 22-ugers progression, alder, pensionering og ungdomserstatning. Sammenhold med U1.1.

## Trin 3 — U1.3: indtægter
Kontroller billetsalg (hjemme/ude), sponsor, medier, pokalpræmier, spillersalg, ugekategorisering, bogføringsafstemning, lån som finansiering og håndtering af ugyldige poster. Afklar klassifikation af lån før trin 3 godkendes. Ingen uautoriserede satsændringer.

## Trin 4 — U1.4: investeringer
Kontroller stadion, træning, medicinsk anlæg og akademi: købspris, vedligeholdelse, maksimalniveau, likviditet, bogført værdi, prognose og uændrede økonomiske satser. Kontroller at preview ikke muterer spilstatus.

## Trin 5 — U1.5: samlet integration og regression
Kør alle tests fra trin 1–4 samlet, TypeScript, build, regressionskontrol og karrierestresstest. Sammenhold med Bilag A. Afvigelser og fejl klassificeres før én samlet godkendelse. Ingen merge på main uden godkendelse.

## Bilag A — reference fra afsluttet CI-maraton (24. december 2026)
- Kørsel: https://github.com/tcp-maker/DKManager25/actions/runs/51551469629
- Commit: 697418b77fa67451fd4d93709f137827f83bccaf
- GitHub Actions: completed / success.
- Job test-and-build: success (TypeScript, automatiske tests og app-build).
- Jobs ap2-full-careers (0) til (5): alle success.
- Seks jobs × ti isolerede karrierer × tyve sæsoner = 60 karrierer og 1.200 sæsoner i planlagt testomfang.
- Nul fejlede jobs. Dette er IKKE dokumentation for nul fejlede individuelle assertions uden gennemgang af testlog.
- Android Debug APK: https://github.com/tcp-maker/DKManager25/actions/runs/51551469672 — success.
- Referencekørslen var en fælles CI, ikke en dokumenteret sekventiel U1.1–U1.5-test.

## Bilag B — ændrings- og afvigelsesprotokol
For hvert trin registreres: baseline fra Bilag A, præcis kodeændring, testkørsel og SHA, antal beståede/fejlede tests, funktionelle afvigelser, regressionsrisiko, rettelse og gentest. Ingen tests markeres bestået alene på grundlag af Bilag A.

## Godkendelsesport
Fem særskilte resultater; én samlet rapport; én samlet brugeraccept; derefter integration.
