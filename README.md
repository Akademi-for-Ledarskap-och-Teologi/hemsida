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
| `utbildning` | /utbildning | Korten för alla program under rubriken och videon (samma rutor som kurskatalogen). Klick går till programsidan. Texterna från SharePoint-listan *Utbildningstexter* |
| `forskning` | /forskning | Forskningssidan under Squarespace-toppen – texten från SharePoint-listan *Forskningstexter*, PDF:erna från Webbfiler › Forskning |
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

Allt innehåll som går att ändra ligger i Microsoft 365 och hämtas via ALT:s backend
(`antagning-api`, `https://alt-antagning-api.azurewebsites.net`). Ingenting hämtas längre från Google.

- **SharePoint Hemsida** (`/sites/Hemsida`): listorna *Personal*, *Utbildningstexter*, *Forskningstexter*, *Kontaktsidan*,
  *Gradientbilder* och *IPS-publikationer*, och biblioteket *Webbfiler* (Personalbilder, Gradientbilder,
  Uppsatser, Forskning, IPS-publikationer).
- **SharePoint Antagning** (`/sites/antagning`): kurskatalogen (*Kurser*, *Katalogtexter*), kursöversikten och
  - *Kurser* följer PDF:erna i Katalogdata › Kursplaner (`kurssynk.js`, var kvart och efter varje kursöversikt): kurs utan kursplan får Används = Nej (raden raderas aldrig, och dolda-för-hand rörs inte), kurs med kursplan visas igen, och en kursplan utan rad skapar en ny rad ur filnamnet. Körs även med `POST /api/drift/synka-kurser` (master key). Tom mapp eller en synk som skulle dölja mer än hälften ändrar inget.
  kursplanerna (*Katalogdata*).
- **Key Vault** `kv-alt-antagning`: Instagram-nyckeln.

Innehållet ändras där – inte här. Svarar inte backend visar blocken texten som står i koden.

## Utbildningssidan

Korten på /utbildning (ett per program) ändras i SharePoint-listan **Utbildningstexter** (webbplatsen Hemsida).
En rad per program: Ordning (lägst först), Synlig (Ja/Nej), Rubrik, Fråga på kortet, Beskrivning, Faktarad, Färg (hex),
Textfärg (Ljus/Mörk), Länk till programsidan, Knapptext och Länk till kursplaner.
**Bilderna** väljs i listan *Gradientbilder* (Block = `utbildning`, Ruta = programmets rubrik, t.ex. `Pastorsprogrammet`) och styrs
precis som på de andra sidorna: bild, gradientfärg, läge och zoom, och `#bildfokus`. Finns ingen rad där används kurskatalogens bild för samma program. Ändra inte kolumnen *Program-ID*. Rubriken och videon högst upp ligger kvar i Squarespace.
Listan skapas och fylls med startdata av `POST /api/drift/installera-webb`. Svarar backend inte visas texterna som står i `block/utbildning.html`.
Squarespace-blocket är bara `<div data-alt-block="utbildning"></div>` och laddaren.

## Forskningssidan

All text på /forskning ändras i SharePoint-listan **Forskningstexter** (webbplatsen Hemsida).
Länkar skrivs `[text](https://…)`, och PDF:er `[text](pdf:filnamn.pdf)`.
PDF:erna ligger i Webbfiler › Forskning, i undermapparna *Forskningsstrategi*, *Forskningsrapporter* och
*Övriga PDF-filer*. En ny PDF i de två första dyker upp i listan längst ner på sidan, med filnamnet som titel.
Så länge de mapparna är tomma används de gamla länkarna på Squarespace.

## Sökningen

Sökblocket (`block/sok.html`) söker i `sokindex.json`. Indexet byggs av `verktyg/bygg-sokindex.mjs`, som öppnar
varje sida i `altutbildning.se/sitemap.xml` i en riktig webbläsare, väntar in kodblocken och sparar texten per rubrik.
Det körs automatiskt (GitHub Actions → *Bygg sökindex*) varje natt och när ett kodblock ändras.
Vill du uppdatera direkt: *Actions → Bygg sökindex → Run workflow*.
Kodblock med flikar (år 1, år 2 … och inriktningar) klickas igenom, så att även det som bara syns i en annan flik
kommer med. En sökträff öppnar sidan med `#hitta=…` (och fliken först, t.ex. `#ar=3&inr=past&hitta=…`), och `loader.js`
rullar fram till rätt rubrik. Nya flikbaserade block hittas automatiskt om flikarna har `role="tab"`.

## Gradientbilder (bilder i rutorna)

Bilderna i rutorna (med färgtoning) styrs från SharePoint Hemsida – inte här i koden:

- **Mapp:** Webbfiler › *Gradientbilder* – ladda upp bilderna hit.
- **Lista:** *Gradientbilder*.
  En rad per ruta: Block, Ruta, Bild (filnamn i mappen eller en bildlänk), Gradientfärg (valfri),
  Sidled/Höjdled ruta (%), Sidled/Höjdled stor ruta (%) och Zoom ruta/stor ruta (%, 100–300).
  Tom bildcell = vanlig färgruta.
- **Finjustera** vilken del av bilden som syns: lägg till `#bildfokus` i adressen
  (t.ex. `altutbildning.se/teologiaret#bildfokus`), ställ in och klicka *Kopiera till listan*,
  och klistra in värdena på rätt rad i listan.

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
Koden ligger i `kursinfo.js`. Texten sparas i besökarens webbläsare; läggs en ny kursplan in med nytt
filnamn (nytt läsår) läses den automatiskt. Hittas ingen sådan rubrik i PDF:en visas bara knappen till kursplanen.

## Överlämning

Repot ligger i organisationen **Akademi-for-Ledarskap-och-Teologi** på GitHub. Lägg till den som tar över som *Owner*
under organisationens *People*, så har den full åtkomst.

## Instagram

| Fil | Används av | Vad den gör |
|---|---|---|
| `antagning-api` `/api/instagram` | `startsida` (`CONFIG.instagramUrl`) | Hämtar de senaste inläggen från @altutbildning. Nyckeln ligger i Key Vault (hemligheten `ig-token`) och förnyas varje måndag. |
| `apps-script/instagram.gs` | – | Det gamla Apps Script-flödet. Används inte längre; sparas bara som referens. |

