# AP2 isoleret – kravmatrix og videreførelse
27.12.2026 · AP0's aktuelle overgang fra AP1 til AP2 · afgrænsning til godkendelse, ikke testresultat eller frigivelse.

## Låst udgangspunkt
- AP1: `f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d` ([commit](https://github.com/tcp-maker/DKManager25/commit/f3ed8e4b545fd3ad598edd274f4f3e0ecddcf03d)).
- AP2-arbejdsgren [work/ap0-ap1-ap2](https://github.com/tcp-maker/DKManager25/tree/work/ap0-ap1-ap2) oprettet fra denne commit; sammenligning viste 0 ændrede filer. AP1 er reference, ikke en ny udviklingsopgave.
- AP2 isoleret betyder, at kun AP2's krav og ændringer behandles på det godkendte AP1-grundlag. Anden pakkekode indføres ikke. Main berøres ikke.

## Oprindelig pakkeidé
AP2 – Integreret karriere- og stresstest. Afprøv spillets bæredygtighed og tilstands-/regelkonsistens under belastning, herunder økonomi/konkurs, sæsonskifte, længere karrierer, integreret balance og reproducerbar test i CI.

## Kilder og foreløbig dækningsanalyse
Historisk [PR #99](https://github.com/tcp-maker/DKManager25/pull/99), [commit 5237733c](https://github.com/tcp-maker/DKManager25/commit/5237733c758c793332108914f5a84acbb0ca7557), [diff mod historisk AP1](https://github.com/tcp-maker/DKManager25/compare/81298478c2de450b5f399498d3df2070bd3ebb9d...5237733c758c793332108914f5a84acbb0ca7557): 16 commits, otte filer (seks testfiler, ét script og CI). Ingen produktkode i denne diff. Historisk [CI #173](https://github.com/tcp-maker/DKManager25/actions/runs/51492789823) success på merge-commit; dette push-workflow kører ikke de seks fuldkarriere-klynger (PR-betingelse). Ingen automatisk overførsel af historisk PASS som accept af ny AP2-revision.

| ID | Krav fra pakkeplan | Genbrugeligt eksisterende arbejde | Manglende/afgrænsning til ny evidens |
|---|---|---|---|
| AP2.1 / Ø5 | Konkurs og økonomisk stresstest | ap2EconomyStress: positiv likviditet, insolvensgrænse, gæld, recovery i rene beregninger | Verificér faktisk ugentlig afregning, kredit/konkurs og robust persistering af konkursstatus; adskil solvent og insolvent forløb. En regelkorrekt konkurs er ikke testfejl. |
| AP2.2 / L9 | Sæsonskifte | ap2SeasonContinuity: 20 sæsoner, 48 klubber, 22 kampe, arkiv, ligamedlemskab | Verificér relevant sidste uge → ny sæson med faktisk spiltilstand, næste lovlige kamp, arkiv, trupændringer og gendannelse. Genbrug ligainvarianter. |
| AP2.3 / L11 | 60 karrierer × 20 sæsoner | ap2CareerTrajectories: 60 ligaforløb; ap2FullCareerValidation: én fuld GameProvider-karriere pr. frisk proces, 60 indekser i CI | Historisk full-career runner benytter 1 mia. startkapital, alder 19, løn 1.000, fastlagte kampresultater og ingen løbende erstatningstransfer. Bevar kontinuitetsbevis som sådant; afklar krav til realistiske startsituationer, fornyelse og antal fulde forløb før acceptkørsel. Ikke 60 nye forløb blot for gentagelsens skyld, men intet bortfald af godkendt 60-krav. |
| AP2.4 / A10 | Integreret balance | ap2IntegratedBalance: 48 klubbers afstemte forecasts, lån, distressed-klub; ap2LongRunPlayerFinance: 60 forenklede spiller-/økonomiforløb | Afprøv sammenhæng mellem faktisk økonomisk afregning, sport, trupfornyelse, spillets gældende beslutningsmuligheder og realistiske udgangspunkt. Fastlæg nødvendige scenarier og kriterier før kørsel; skeln mellem intern konsistens og balancemåling. |
| AP2.5 / U14 | Stresskontrol i CI | ap2-stress-check.sh; CI matrix 6 × 10 fulde karrierer på PR | Releasegate knyttet til eksakt kandidat, rådata pr. test/scenarie, eksplicit dækning og status. Manglende/skipped job kan ikke tælles som bestået. Ingen lange CI-kørsler efter hver lille ændring. |

## Metode
1. Afstem denne foreløbige kravmatrix med de oprindeligt godkendte detailkriterier. De fem forbedringspunkter er kendte; fuldstændige oprindelige acceptkriterier er endnu ikke fundet uafhængigt. Afgræns realistiske scenarier og eventuelle normative tolerancer eksplicit; intet nyt balancekrav antages godkendt.
2. Genbrug/harmoniser kun relevante AP2-filer mod låst AP1. Bevar sporbarhed fra kilder til krav. Der må kun korrigeres produktkode ved konkret dokumenteret AP2-blokering; registrér andre observationer uden at introducere andre pakkers produktændringer.
3. Én konsolideret AP2-kvalitetssikring på fastlåst kandidat, med målrettet diagnostik alene ved konkret behov. Bevar revisionsidentisk evidens, hvor relevans og ækvivalens er dokumenteret; kræv obligatoriske resultater, ikke blot grønt CI-signal.
4. Rådatavalidering før accept: rå logs, rå filer, rå data, manifest/checksummer, commit, test-ID, scenarieparametre/seed hvor relevant, forventet og faktisk udfald, totaler og afvigelser. Sammenhold data og uafhængig opsummering; ingen sammenblanding af historisk og ny kørsel.
5. STOP A: AP2 skal som særskilt pakke være fuldt dokumenteret og godkendt af brugeren. STOP B: AP0's overgang godkendes; derefter målrettet kumulativ AP1+AP2-verifikation. STOP C: særskilt kumulativ frigivelsesgodkendelse. Ingen videre pakke før portene er passeret.

Status: AP2 afgrænset; ingen ny testkørsel, kodeoverførsel, merge eller deployment. Næste skridt: færdig afstemning og godkendelse af AP2's detaljekrav og konsolideret udviklings-/testspecifikation.
