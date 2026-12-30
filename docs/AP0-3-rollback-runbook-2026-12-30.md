# AP0:3 – kontrolleret tilbageførsel (30.12.2026)

**IKKE en udgivelsesgodkendelse.** Denne isolerede kladde er baseret på main 419ddb32db46289b39b23fab0196949369ed6c9e med alene tre lagerfiler fra den godkendte integrationsrevision c7e518b9ebcbb2b46d8859958535714d0908cafb. Den gamle spilmodel er ikke generelt kompatibilitetsgodkendt med alle AP3-tilstande. Vercel-produktion er uændret.

## Før frigivelse
- Bekræft integrationens CI, godkendt revision og praktisk PWA-prøve på separat preview.
- Spilleren eksporterer sin aktuelle karriere som ekstern JSON før opdateringen (og kontrollerer at filen findes). Bevar den uændret.
- Dokumentér produktionsbaseline: deployment dpl_Gbu8mxLNk4qsx8KTdySLeNuwixe7, commit 419ddb32db46289b39b23fab0196949369ed6c9e.

## Hvis der opstår en kritisk fejl
1. STOP ny udgivelse. Prioritér en korrigeret version fremfor tilbageførsel af spilmodellen (roll-forward), især hvis AP3 har afviklet runder, nye banktransaktioner eller andre AP3-specifikke tilstande.
2. Eksportér også den seneste AP3-karriere separat, hvis appen kan åbnes. Slet aldrig browserdata, PWA eller den aktive gemning for at fremtvinge en tilbageførsel.
3. En direkte tilbageførsel til gammel produktion kan afvise dkm-lz-1. Den verificerede recovery-skærm bevarer data i lageret. Afvisning må ikke behandles som faktisk filkorruption.
4. Den foreliggende lagerkompatible kladde kan læse den nye komprimering og bevarer komprimeringen ved gemning. Den er kun testet med en migreret, kontrolleret gammel karriere. Brug den ikke til automatisk bred nedgradering af AP3-karrierer. En kontrolleret tilbageførsel forudsætter særskilt godkendelse, sikkerhedskopi og kontrol af klubbens tilstand. Ved tvivl bevar AP3-data og ret fremad.
5. Gentest på separat adresse, gendan pre-upgrade JSON hvis kontrolleret tilbageførsel er nødvendig, og saml godkendelse før promotion.

## Lokal browser-evidens
Chromium, mobilvisning (ikke fysisk iPhone), samme origin med skiftende produktionsbuilds: 19 afsluttede sæsoner, 20. sæson uge 1. JSON-eksport før opgradering; migrering dictionary → LZ; offline reload; ny browserproces; direkte rollback afvist med bytes intakte; lagerkompatibel kladde læser og gemmer LZ; ekstern backupimport genskaber den kontrollerede tilstand. Alle syv faser bestod. Ingen page errors. Testen er afgrænset; ingen produktion eller main er ændret.
