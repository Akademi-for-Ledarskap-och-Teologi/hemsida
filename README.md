# ALT – kodblock för altutbildning.se

All egen kod på [altutbildning.se](https://www.altutbildning.se) ligger här. Squarespace-sidorna innehåller bara en kort
snutt som hämtar koden härifrån. **Ändra alltid koden här – inte i Squarespace.**

## Så fungerar det

Varje kodblock i Squarespace innehåller bara två rader:

```html
<div data-alt-block="personalregister"></div>
<script src="https://akademi-for-ledarskap-och-teologi.github.io/hemsida/loader.js"></script>
```

`loader.js` hämtar `block/personalregister.html` från GitHub Pages, lägger in den på sidan och kör koden.
En ändring som sparas (committas) här syns på hemsidan efter 1–2 minuter.

## Kodblocken

| Fil i `block/` | Sida | Vad det är |
|---|---|---|
| `sidfot` | alla sidor (sidfot) | Sidfoten (ligger i sidfoten på alla sidor) |
| `startsida` | / (startsidan) | Startsidan, allt under videon: sök, Om oss/Utbildning/Ansökan, nyheter, kalender och dagens ord i ett block |
| `dagens-ord` | (används inte längre) | Fristående Dagens ord – ingår nu i `startsida` |
| `kontakt` | /kontakt | Översta delen av /kontakt |
| `personalregister` | /kontakt | Personalregistret på /kontakt |
| `pastorsprogram` | /pastorsprogram | Klickbar årsplan på /pastorsprogram |
| `kursplaner` | /kursplaner | Kursplaner på /kursplaner |
| `teologiaret` | /teologiaret | Klickbar studieplan på /teologiaret |
| `teologiprogram` | /teologiprogram | Klickbar årsplan på Teologiprogrammets sida |
| `diakoniterminen` | /diakoniterminen | Klickbar studiegång på /diakoniterminen |
| `missionsterminen` | /missionsterminen | Klickbar studiegång på /missionsterminen |
| `bibellasningskalkylator` | /vanliga-fragor | Bibelläsningskalkylatorn på /vanliga-fragor |
| `ips-publikationer` | /ips-publikationer | Publikationslistan på /ips-publikationer |
| `uppsatser` | /uppsatser | Uppsatsarkivet på /uppsatser |
| `forskning` | /forskning | Forskningssidan under Squarespace-toppen – texten från kalkylarket *Forskning – texter på hemsidan*, PDF:erna från Drive |
| `kurskatalog` | /kurskatalog (opublicerad) | Kurskatalogen med studieplan |
| `ansokan` | /testansokan (opublicerad) | Ny ansökningsguide, ska ersätta /ansokan |
| `antagning` | /testansokan (opublicerad) | Hela ansökningssidan: nedräkning, inloggning, kurskatalogen (laddas in av blocket) och ansökan med uppladdning. Ska ersätta /ansokan och /kurskatalog. Backend i `antagning-api/` |
| `sok` | (används inte längre) | Fristående sökblock – sökningen ingår nu i `startsida` |

## Ändra något

1. Öppna filen i `block/` här på GitHub och klicka på pennan (Edit).
2. Gör ändringen och klicka **Commit changes**.
3. Vänta 1–2 minuter och ladda om sidan på altutbildning.se.

Gick något fel? Öppna filens **History**, välj den tidigare versionen och återställ den.

## Lägga till ett nytt kodblock

1. Lägg en ny fil i `block/`, t.ex. `block/nyhetsbrev.html`, med HTML, `<style>` och `<script>` som vanligt.
2. Lägg ett kodblock i Squarespace med:
   ```html
   <div data-alt-block="nyhetsbrev"></div>
   <script src="https://akademi-for-ledarskap-och-teologi.github.io/hemsida/loader.js"></script>
   ```

## Data som blocken hämtar

Flera block hämtar innehåll från Google Drive (t.ex. personalregistret från kalkylarket *ALT Personalregister*
och bilder från mappen *Personalbilder - Hemsida*). Innehållet ändras där – inte här.
Google-API-nyckeln som används är bara för läsning av offentligt delade filer. Lås den till
`altutbildning.se/*` under *API-nycklar → Begränsningar för webbplatser* i Google Cloud Console.

## Forskningssidan

All text på /forskning ändras i kalkylarket **Forskning – texter på hemsidan** (ALT / *Forskning – hemsida*), flik *Texter*.
Länkar skrivs `[text](https://…)`, och PDF:er i Drive `[text](pdf:filnamn.pdf)`. Fliken *Så här ändrar du* förklarar mer.
PDF:erna ligger i undermapparna *Forskningsstrategi*, *Forskningsrapporter* och *Övriga PDF:er*. En ny PDF i de två
första dyker upp i listan längst ner på sidan, med filnamnet som titel. Tills PDF:erna finns i Drive används de gamla
länkarna på Squarespace.

## Sökningen

Sökblocket (`block/sok.html`) söker i `sokindex.json`. Indexet byggs av `verktyg/bygg-sokindex.mjs`, som öppnar
varje sida i `altutbildning.se/sitemap.xml` i en riktig webbläsare, väntar in kodblocken och sparar texten per rubrik.
Det körs automatiskt (GitHub Actions → *Bygg sökindex*) varje natt och när ett kodblock ändras.
Vill du uppdatera direkt: *Actions → Bygg sökindex → Run workflow*.
Kodblock med flikar (år 1, år 2 … och inriktningar) klickas igenom, så att även det som bara syns i en annan flik
kommer med. En sökträff öppnar sidan med `#hitta=…` (och fliken först, t.ex. `#ar=3&inr=past&hitta=…`), och `loader.js`
rullar fram till rätt rubrik. Nya flikbaserade block hittas automatiskt om flikarna har `role="tab"`.

## Gradientbilder (bilder i rutorna)

Bilderna i rutorna (med färgtoning) styrs från Google Drive – inte här i koden:

- **Mapp:** ALT / *Gradientbilder* – ladda upp bilderna hit.
- **Kalkylark:** *Gradientbilder – koppling till block* (i samma mapp), flik *Koppling*.
  En rad per ruta: Block, Ruta, Bild (filnamn i mappen eller en bildlänk), Gradientfärg (valfri),
  Sidled/Höjdled ruta (%), Sidled/Höjdled stor ruta (%) och Zoom ruta/stor ruta (%, 100–300).
  Tom bildcell = vanlig färgruta.
- **Finjustera** vilken del av bilden som syns: lägg till `#bildfokus` i adressen
  (t.ex. `altutbildning.se/teologiaret#bildfokus`), ställ in och klicka *Kopiera till arket*,
  klistra in i kolumn E på rätt rad.

Koden ligger i `gradientbilder.js` och används av teologiaret, pastorsprogram, teologiprogram,
diakoniterminen, missionsterminen, ansokan, kurskatalog och bibellasningskalkylator.

## Kursinfo i popup

Klickar man på en kursruta i teologiaret, pastorsprogram, teologiprogram, diakoniterminen,
missionsterminen eller kurskatalogen öppnas en ruta med kursens uppgifter, knapp till kursplanen
och texten under **Innehåll och arbetsformer**. Texten läses direkt ur kursplanens PDF (samma som länkarna
"Kursplan ↓"), så den uppdateras när kursplanen byts ut.

**Kursplanerna ligger i SharePoint:** Antagning › Katalogdata › *Kursplaner* (undermappar = ämnen på /kursplaner).
Filnamnet ska börja med kurskoden och sluta med läsåret, t.ex. `BI101P Bibel, tro och tolkning 26–27.pdf`.
Blocken hämtar listan och PDF:erna via `https://alt-antagning-api.azurewebsites.net/api/kursplaner`.
Svarar inte API:t används Drive-mappen *KURSPLANER HEMSIDA* som reserv.
Koden ligger i `kursinfo.js`. Texten sparas i besökarens webbläsare; byts en kursplan ut får den
ett nytt Drive-id och läses då om automatiskt. Hittas ingen sådan rubrik i PDF:en visas bara knappen till kursplanen.

## Överlämning

Repot ligger i organisationen **Akademi-for-Ledarskap-och-Teologi** på GitHub. Lägg till den som tar över som *Owner*
under organisationens *People*, så har den full åtkomst.

## Apps Script

| Fil | Används av | Vad den gör |
|---|---|---|
| `antagning-api` `/api/instagram` | `startsida` (`CONFIG.instagramUrl`) | Hämtar de senaste inläggen från @altutbildning. Nyckeln ligger i Key Vault (hemligheten `ig-token`) och förnyas varje måndag. |
| `apps-script/instagram.gs` | `startsida` (`CONFIG.instagramReserv`) | Det gamla Apps Script-flödet, reserv tills Azure-flödet är verifierat. |

