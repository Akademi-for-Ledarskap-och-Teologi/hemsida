# ALT Antagning – backend

Backend för ansökningsverktyget (blocket `block/antagning.html`). Azure Functions, Node 22, i resursgruppen
`rg-alt-antagning` (Sweden Central). Inga hemligheter: appen loggar in mot ALT:s Microsoft 365 med den hanterade
identiteten `id-alt-antagning` via en federerad autentiseringsuppgift på appregistreringen *ALT Antagning backend*.

## Delar

| Fil | Vad |
|---|---|
| `src/index.js` | Kopplar adresserna till funktionerna |
| `src/handlers.js` | All logik: ansökningar, uppladdning, besked |
| `src/auth.js` | Kontroll av sökandens inloggning (Entra External ID, `altantagning.ciamlogin.com`) |
| `src/lagring/` | Lagringslagret. `sharepoint.js` i drift, `minne.js` i tester. Inget annat pratar med SharePoint. |
| `src/mejl.js` | Mejl från antagning@altutbildning.se |

## Adresser

| Metod | Adress | |
|---|---|---|
| GET | `/api/utbud` | Det som går att söka nu (publicerat och inom datum) |
| GET | `/api/ansokningar` | Den inloggades ansökningar och dokument |
| POST | `/api/ansokningar` | Ny ansökan (utkast) |
| PATCH | `/api/ansokningar/{id}` | Spara ändringar (bara utkast och komplettering) |
| POST | `/api/ansokningar/{id}/skicka` | Skicka in |
| POST | `/api/ansokningar/{id}/svar` | Antagen sökande tackar ja eller nej (`{"svar":"ja"}` eller `{"svar":"nej"}`); sparas i kolumnen Svar, antagning@ får mejl |
| POST | `/api/ansokningar/{id}/aterta` | Ta bort utkast eller återkalla: ansökan och dess dokument raderas helt |
| POST | `/api/ansokningar/{id}/dokument?typ=betyg&filnamn=x.pdf` | Ladda upp (PDF/JPG/PNG, högst 10 MB, typen kontrolleras på innehållet) |
| GET | `/api/webb/personal`, `/api/webb/utbildning`, `/api/webb/forskning`, `/api/webb/kontakt`, `/api/webb/gradientbilder` | Hemsidans listor på webbplatsen Hemsida, som rader med rubrikrad (samma form som de gamla Google-arken). Bildnamn byts mot adresser. |
| GET | `/api/webb/filer/uppsatser`, `/api/webb/filer/forskning` | PDF:erna i Webbfiler/Uppsatser och Webbfiler/Forskning (samma format som förut, `description` = kolumnen Rubrik) |
| GET | `/api/webb/fil/{id}?w=700` | En fil i Webbfiler. `w` ger en nedskalad bild, `ladda=1` laddar ner. |
| GET | `/api/instagram` | Startsidans Instagramflöde (samma JSON-format som förut), cache 30 min |
| POST | `/api/drift/instagram-fornya` | (master key) Förnya/kontrollera Instagram-nyckeln nu; görs annars måndagar 05:00 UTC |
| GET | `/api/webb/ips` | IPS-publikationerna: PDF:erna i Webbfiler/IPS-publikationer med uppgifterna ur listan IPS-publikationer |
| POST | `/api/drift/installera-webb` | Skapar listor, bibliotek och mappar på Hemsida (bara det som saknas). Master key. |
| POST | `/api/drift/installera` | Skapar listor och bibliotek i SharePoint. Kräver Function Appens master key. |

Var tionde minut mejlar backend sökande vars status personalen ändrat till *Komplettering begärs*, *Antagen*,
*Reserv* eller *Ej antagen* i SharePoint-listan Ansokningar.

Regler för sökande: högst tre ansökningar igång samtidigt (allt som inte är *Antagen*, *Reserv* eller *Ej antagen*).
Samma utbildning och termin går bara att söka en gång per inloggning (409 med `befintlig`, sidan erbjuder att öppna den ansökan).
En ansökan som sökanden tar bort eller återkallar raderas helt, med dokumentmappen (den hamnar i webbplatsens papperskorg).
Är den inskickad får antagning@ ett mejl med nummer, namn, e-post och vad som söktes.
Varje natt kl. 03:15 UTC raderas utkast som inte skickats in inom 30 dagar från att de skapades, gamla rader med status Återtagen och
dokumentmappar (namngivna med ett ansökningsnummer) som inte längre hör till någon ansökan. Kör direkt med `POST /api/drift/rensa` (master key, `?torr=1` visar bara vad som skulle raderas).

## Utbudet styrs av Excel-filen i Katalogdata/Utbud

Lägg "Utbud och instruktioner"-filen (xlsx) i biblioteket Katalogdata, mappen Utbud. Var 15:e minut läser backend fliken
"Översikt sökbara kurser & prgm" (eller första fliken) och uppdaterar listan Utbud:

- terminen tas ur rubriken ("... ht26" blir HT 2026),
- en rad per markerad ort: `AA101P-X` med G och Ö blir `AA101P-G` (Göteborg) och `AA101P-Ö` (Örebro); Norr/Syd blir `-NO`/`-SY`,
- utbildning från koden (60TEO/180TP teologi, 180PP pastor, MBV/MST master, DT diakoni, MT mission, annars fristående),
- hp ur namnet, studietakt ur Rubrik, Publicerad = x i kolumnen Publicerad,
- ansökan öppnar 15 mars (HT) / 15 oktober (VT) och stänger 15 april / 15 november, om inte datumen ändrats i listan.

Raderna matchas på kurskod + termin, så id:n som ansökningarna pekar på ligger kvar. Rader som filen lagt in men som
försvunnit ur filen avpubliceras. Rader utan Källa (handskrivna) rörs inte. Kör direkt med `POST /api/drift/las-in-utbud` (master key).

## Appinställningar

`TENANT_ID`, `BACKEND_APP_ID`, `MI_CLIENT_ID`, `SP_SITE_ID` (ALT:s Microsoft 365 och webbplatsen),
`CIAM_TENANT_ID`, `CIAM_CLIENT_ID` (inloggning för sökande), `SP_WEBB_SITE_ID` (webbplatsen Hemsida för hemsidans innehåll), `KEY_VAULT_URL` (Key Vault med Instagram-nyckeln `ig-token`; identiteten behöver rollen Key Vault Secrets Officer), valfritt `IG_VARNA_TILL` (vem som mejlas när nyckeln behöver bytas; annars antagning@), valfritt `MAIL_FROM` och `ANSOKAN_LANK` (länken i mejlen; står på /testansokan tills sidan ersätter /ansokan).
Byt SharePoint-webbplats genom att ge appen skrivrätt på den nya (se instruktionen) och ändra `SP_SITE_ID`.

## Test och driftsättning

```bash
npm test                     # tester mot minneslagring, ingen Azure behövs
# I Azure Cloud Shell:
git clone -b <gren> https://github.com/akademi-for-ledarskap-och-teologi/hemsida && cd hemsida/antagning-api
npm ci --omit=dev && zip -qr ../api.zip . -x 'test/*'
az functionapp deployment source config-zip -g rg-alt-antagning -n alt-antagning-api --src ../api.zip
```
