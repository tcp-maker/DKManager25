# AP3 — samlet selvstændig verifikationskandidat v1.0

**Status: kandidat, ikke AP3-godkendelse. Ingen merge til main, deploy eller ændring af økonomiske satser.**

## Revisionsgrundlag
- AP1+AP2 historisk release: `5237733c758c793332108914f5a84acbb0ca7557`. Main `419ddb32db46289b39b23fab0196949369ed6c9e` inkluderer tidligere AP3-U1/dele; procesforbehold i issue #106 er fortsat åbent.
- U2 `d5f70d516cbe054fb5541bf03bbc3466ea6a294e` er 59 commits foran main.
- P `b21e41bd4b330ed7142c700579a7bcf536c2258b` er 52 commits foran U2 (111 foran main) og indeholder P1–P9, K1–K9/P10-deltest, selvstændig P10 samt stadionfunktionerne. [P-raket](https://github.com/tcp-maker/DKManager25/actions/runs/51884187450) 27/27 jobs PASS; P10 12/12 fresh scenarios og gate PASS.
- H1 fixture `dfdb1401b7626a2ac8f6b9fe83bef87a4107d73f` er divergeret fra P: fælles forfader `7cd6c30878fb7dd3d01cb7c12349c53722c0e0eb`, 76 commits på H1-siden, 169 på P-siden. [H1-T6](https://github.com/tcp-maker/DKManager25/actions/runs/51883574092) 38/38 jobs PASS på `3d89f4099f62dd4b70c35fbcd90be6606c580f62`, 29.724 verificerede GameProvider-commits. [H1-fixtures](https://github.com/tcp-maker/DKManager25/actions/runs/51886192458) 3/3 jobs og 19/19 normale assertions PASS på fixture-revisionen, forventet negativ kontrol FAIL/afvist. [Økonomiaudit](https://github.com/tcp-maker/DKManager25/actions/runs/51883574088) 36/36 jobs PASS på `3d89f4099f62dd4b70c35fbcd90be6606c580f62`, materiel STOP.

De fire historiske nye kørsler har 104/104 grønne CI-jobs. Disse svarer ikke til 104 selvstændige AP3-krav eller til den nye kandidats resultater. Kandidaten udarbejdes på P som base, fordi U2 allerede er dens ancestor. Den anvender den eksisterende AP1/AP2-baseline som nødvendig spilgrundkode, men udvikles og testes på en isoleret arbejdsgren. Dette er ikke AP0’s kumulative frigivelsesgodkendelse.

## Konfliktløsning og bevarede arbejdsspor
- `src/context/GameContext.tsx`: trevejsmerge uden tekstkonflikt. U2/P-spilfunktionalitet bevaret; eneste ændring relativt til P er valgfri H1-observer før persist.
- `src/platform/storage.ts` og `src/platform/saveCodec.ts`: P-versionen bevaret (inkl. på forhånd beregnet plads til valgfrie backups/historik); H1-fixtures genprøvet lokalt mod disse kildefunktioner i browserstub 19/19 PASS.
- `scripts/economy-stress.ts`: tre konflikter løst eksplicit: eksisterende P-rekrutterings- og stadionstrategier bevares; H1-observer/sync og negativ fault-injection, likviditetsdiagnostik, valgfri recoveryMode og slutdata for begge spor indarbejdes. Alle remounts bruger observatøren. Et tidligere bogstaveligt escaped newline i kommentar normaliseres uden at indføre den redundante ekstra rekruttering (P har allerede særskilt 11-spiller emergency path). H1's tidligere positions-assertion er bevaret som harness-kontrol, ikke en ny spilregel.
- Nye årlige `AP3-season-ledger-v1`-poster giver åbning/lukning, indtægter/udgifter opdelt på kategori, journalnetto og sæsonlabel-afstemning samt kapacitet, fans, trup og gæld. Sæsonlabel-afvigelse observeres, ikke automatisk afvist; livstidsregnskabets eksisterende eksakte assertion bevares. Tidligere P-checkpointstruktur bevares.
- Økonomiaudit: tre seeds × fire startdivisioner × tre strategier (36 20-sæsoners scenarier), tidligere R3-klassifikator, valideret seed/strategi, lagringsevidens og komplette årslogger. Legitim økonomisk konkurs er en separat materiel observation, ikke nødvendigvis simulatorfejl.
- H1 fixture, H1-T6, P-raket, isoleret A2 og U2-dynamik kører som genbrugelige workflows fra samme commit. Materiale- og metodekilder kopieret med deres historiske revisioner; ingen forfalskning af gamle resultater.

## Gated testforløb på kandidaten
1. Typecheck, eksisterende data-/lib-enhedstests, build og to nye korte kombinerede karrierer. AP2's særskilte 60×20-årstest er ikke dubleret i AP3-preflight.
2. H1 kvalifikationssuite inkl. negativ kontrol og A2 isoleret kreditdiagnose.
3. Efter preflight + H1-fixtures: H1-T6 (36 scenarier + negative/gate), økonomiaudit (36), P/K/P10-raket (27 jobs), U2 stadion-dynamik (15). Alle på præcis samme kandidat-SHA.
4. Afsluttende teknisk gate STOP ved enhver FAIL/afbrudt/udeladt obligatorisk stream. En grøn teknisk gate beviser ikke materiel AP3-accept.
5. Gennemgå resultater/FP1–FP6. Nye diagnoser føres frem som hypoteser, men gamle testkrav og godkendelser bevares. Balancegrænser og politik aftales før materiel accepttest. H1 praktisk klientdækning, H2–H6, fuld sporbarhed og særskilt brugerapproval skal dokumenteres.

## Fagligt beslutningsgrundlag
B1–B8 og FP1–FP6 videreføres fra `docs/ap3-evidens-og-forbedringspotentiale-v1.0.md`. Absolutte 100 mio. kr. og >22 negative uger er screeningsindikatorer, ikke godkendte grænser. Næste sammenligning skal tage højde for at P/U2-testmanageradfærden afviger fra det gamle H1-auditgrundlag; ændringer mellem revisionerne alene beviser ikke årsag. Foreslåede analyser: kapital målt som tilbagevendende udgiftsuger (og investeringsmuligheder), negativ likviditet i varighed/dybde/genopretning, indtægts-/udgiftskilder, faktiske transfer-/lønpriser og truppens før/efter-sæson-tilstand. Differentier acceptable risikoprofiler og divisioner; ingen arbitrære identiske regnskaber.

**AP3: STOP** indtil én revisionsbundet, materiel og teknisk accept er dokumenteret, særskilt brugerapproval og derefter AP0's kumulative integrations- og frigivelsesporte. Ingen ny release.
