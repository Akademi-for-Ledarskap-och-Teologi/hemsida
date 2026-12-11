// Hemsidans innehåll på SharePoint-webbplatsen Hemsida (appinställningen SP_WEBB_SITE_ID).
// Skilt från Antagning: där finns sökandes personuppgifter, här bara det som visas öppet på altutbildning.se.
// Kolumnordningen är densamma som i de gamla Google-arken, så att blocken läser raderna som förut.

const text = (name, displayName) => ({ name, displayName, text: {} });
const lang = (name, displayName) => ({ name, displayName, text: { allowMultipleLines: true, linesForEditing: 6, textType: 'plain' } });

export const BIBLIOTEK = { displayName: 'Webbfiler', description: 'Filer som visas på altutbildning.se: bilder och PDF:er. Mapparna styr var de syns.' };

// Mappar i Webbfiler (skapas av /api/drift/installera-webb)
export const MAPPAR = {
  personalbilder: 'Personalbilder',
  gradientbilder: 'Gradientbilder',
  uppsatser: 'Uppsatser',
  forskning: 'Forskning',
  ips: 'IPS-publikationer',
};
export const UNDERMAPPAR = {
  forskning: ['Forskningsstrategi', 'Forskningsrapporter', 'Övriga PDF-filer'],
  ips: ['IPS-Rapporter', 'Skrifter utgivna av Insamlingsstiftelsen för Pingstforskning'],
};

// [internt namn, rubrik]. Första kolumnen är Title.
export const LISTOR = {
  personal: {
    displayName: 'Personal',
    description: 'Personalregistret på /personal. En rad per person. Fyll i rollen i varje arbetslag personen hör till (tomt = inte med). Nya arbetslag: lägg till en textkolumn. Bild = filnamnet i Webbfiler/Personalbilder.',
    kolumner: [['Title', 'Namn'], ['Epost', 'E-post'], ['Verksamhetsledning', 'Verksamhetsledning'], ['Verksamhetsstod', 'Verksamhetsstöd'],
      ['Samordnare', 'Samordnare'], ['Bibelvetenskap', 'Bibelvetenskap'], ['PraktiskTeologi', 'Praktisk teologi'],
      ['HistSystTeologi', 'Historisk-systematisk teologi'], ['Studieledare', 'Studieledare'], ['Profilsida', 'Profilsida'], ['Bild', 'Bild']],
    dynamisk: true,   // egna kolumner som personalen lägger till kommer med (nya arbetslag)
  },
  forskningstexter: {
    displayName: 'Forskningstexter',
    description: 'Texterna på /forskning. Ändra bara Text. Länkar skrivs [text](adress), PDF:er i Webbfiler/Forskning som [text](pdf:filnamn.pdf).',
    kolumner: [['Title', 'Nyckel'], ['VarPaSidan', 'Var på sidan'], ['Text', 'Text']],
    langa: ['Text'],
  },
  kontakt: {
    displayName: 'Kontaktsidan',
    description: 'Texterna på /kontakt. Del = Sidhuvud, Ärende, Besök, Betalning eller Faktura.',
    kolumner: [['Title', 'Del'], ['Rubrik', 'Rubrik'], ['Text', 'Text'], ['Lank', 'Länk (valfri)'], ['Kopieringsknapp', 'Kopieringsknapp']],
  },
  gradientbilder: {
    displayName: 'Gradientbilder',
    description: 'Bilderna i rutorna på hemsidans block. Bild = filnamn i Webbfiler/Gradientbilder eller en bildlänk. Sidled/Höjdled 0–100 (%), Zoom 100–300 (%). Tomt = standard.',
    kolumner: [['Title', 'Block'], ['Ruta', 'Ruta'], ['Bild', 'Bild (filnamn i mappen Gradientbilder, eller bildlänk)'], ['Gradientfarg', 'Gradientfärg (valfri)'],
      ['SidledRuta', 'Sidled ruta (%)'], ['HojdledRuta', 'Höjdled ruta (%)'], ['SidledStor', 'Sidled stor ruta (%)'], ['HojdledStor', 'Höjdled stor ruta (%)'],
      ['ZoomRuta', 'Zoom ruta (%)'], ['ZoomStor', 'Zoom stor ruta (%)'], ['Kommentar', 'Kommentar']],
    langa: ['Kommentar'],
  },
  utbildningstexter: {
    displayName: 'Utbildningstexter',
    description: 'Korten på /utbildning. En rad per program. Lägre Ordning visas först, Synlig = Nej döljer kortet. Färg som #2f575f, Textfärg Ljus eller Mörk. Bild = filnamn i Webbfiler/Gradientbilder eller en bildlänk.',
    kolumner: [['Title', 'Program-ID (ändra inte)'], ['Ordning', 'Ordning'], ['Synlig', 'Synlig (Ja/Nej)'], ['Rubrik', 'Rubrik'], ['Fraga', 'Fråga på kortet'], ['Beskrivning', 'Beskrivning'], ['Faktarad', 'Faktarad'], ['Farg', 'Färg (hex)'], ['Textfarg', 'Textfärg (Ljus/Mörk)'], ['Bild', 'Bild (filnamn i mappen Gradientbilder, eller bildlänk)'], ['Lank', 'Länk till programsidan'], ['Knapptext', 'Knapptext'], ['Kurslank', 'Länk till kursplaner']],
    langa: ['Beskrivning'],
    start: [["TA", "1", "Ja", "Teologiåret", "Är du nyfiken på att stanna upp och tänka djupare kring de stora frågorna i livet?", "Teologiåret ger dig möjlighet att prova på teologiska studier i en miljö som kombinerar akademisk reflektion med personlig fördjupning. Kan läsas i Göteborg, Jönköping, Malmö, Stockholm och Örebro och omfattar 60 hp.", "60 hp · Göteborg, Jönköping, Malmö, Stockholm, Örebro", "#2f575f", "Ljus", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/acd91f40-fa2f-404e-8299-a738fe0c6950/DSC04094.jpg", "https://altutbildning.se/teologiaret", "Läs om Teologiåret", "https://altutbildning.se/kursplaner"], ["PP", "2", "Ja", "Pastorsprogrammet", "Är du redo att utforska din kallelse för tjänst i Guds rike?", "Pastorsprogrammet ger dig redskapen du behöver för att gå in i en församlingstjänst, genom teologi i kombination med ledarskap. Läses på våra fem orter eller i hybridform, ger en kandidatexamen i teologi och har ett skräddarsytt tvåårigt förlopp för dig som redan har en utbildning.", "2–4 år · kandidatexamen · på plats eller hybrid", "#c07a63", "Ljus", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/bbc6e113-7616-424e-9019-886f24b6da2e/Arches+-+2.jpg", "https://altutbildning.se/pastorsprogram", "Läs om Pastorsprogrammet", "https://altutbildning.se/kursplaner"], ["TP", "3", "Ja", "Teologiprogrammet", "Vad är det som formar våra djupaste övertygelser?", "Teologi är ett reflekterande och kritiskt utforskande av frågor om mening, sanning och hopp, med fokus på den kristna traditionens texter, tankevärldar och praktiker. Teologiprogrammet kan läsas på våra fem orter och ger dig en kandidatexamen i teologi.", "Kandidatexamen i teologi · 5 orter", "#303636", "Ljus", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/acd91f40-fa2f-404e-8299-a738fe0c6950/DSC04094.jpg", "https://altutbildning.se/teologiprogram", "Läs om Teologiprogrammet", "https://altutbildning.se/kursplaner"], ["DT", "4", "Ja", "Diakoniterminen", "Längtar du efter att stödja människor i olika typer av utsatthet?", "Diakoniterminen vänder sig till dig som vill ha en utbildning inom socialt arbete och diakoni med teologisk fördjupning och reflektion. Här tränas du att se de sociala uppgifterna och livet i samhället i ett kristet perspektiv.", "Hösttermin · hybrid · 25–100 %", "#a6b6a1", "Mörk", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/372f6162-4fea-4831-968b-76507330e295/unsplash-image-nF8xhLMmg0c.jpg", "https://altutbildning.se/diakoniterminen", "Läs om Diakoniterminen", "https://altutbildning.se/kursplaner"], ["MT", "5", "Ja", "Missionsterminen", "Vill du arbeta interkulturellt utomlands eller i Sverige?", "Missionsterminen vill stärka den teoretiska kunskapen om kultur och omvärld och fördjupa reflektionen kring din egen roll och tjänst i interkulturella sammanhang, i Sverige eller utomlands.", "Vårtermin · hybrid · 25–100 %", "#c8a24a", "Ljus", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/3fdddcb2-83a7-42e9-beef-f61654c1ead0/DSC01665.jpg", "https://altutbildning.se/missionsterminen", "Läs om Missionsterminen", "https://altutbildning.se/kursplaner"], ["MA", "6", "Ja", "Masterprogrammet", "Vad innebär det att tänka teologiskt på avancerad nivå?", "Masterprogrammet i teologi riktar sig till dig som vill fördjupa din teologiska kompetens och utveckla ett moget, analytiskt och reflekterat förhållningssätt till den kristna traditionen i dialog med samtida frågor.", "1–2 år · magister eller master · distans", "#303636", "Ljus", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/1774513755858-KA5RKGEVLH5FSOJBDWL1/unsplash-image-hHL08lF7Ikc.jpg", "https://altutbildning.se/masterprogram", "Läs om Masterprogrammet", "https://altutbildning.se/kursplaner"], ["FK", "7", "Ja", "Fristående kurser", "Vill du fördjupa dig i teologins värld?", "Vi erbjuder en rad fristående kurser som kan läsas på plats, i hybridform eller på distans, för dig som vill reflektera djupare över livets stora frågor om Gud, människa och skapelse.", "På plats, hybrid eller distans", "#c5c2a0", "Mörk", "https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/fd9cf3d1-1b1e-40f8-b341-d20f4d0dbf89/ALT+Dagarna+HT2639+-+stor.jpeg", "https://altutbildning.se/fristende-kurser", "Läs om fristående kurser", "https://altutbildning.se/kursplaner"]],
  },
  ips: {
    displayName: 'IPS-publikationer',
    description: 'Uppgifterna om PDF:erna i Webbfiler/IPS-publikationer. En rad per PDF; Fil = filnamnet. Saknas raden visas PDF:en med filnamnet som titel.',
    kolumner: [['Title', 'Titel'], ['Fil', 'Fil'], ['Serie', 'Serie (mappnamn)'], ['Nr', 'Nr'], ['Undertitel', 'Undertitel'], ['Forfattare', 'Författare/redaktör'],
      ['Ar', 'År'], ['ISBN', 'ISBN'], ['Kop', 'Köp (länk)'], ['Om', 'Om utgåvan'], ['Nyutgava', 'Nyutgåva (Ja/Nej)'], ['Innehall', 'Innehåll']],
    langa: ['Om', 'Innehall'],
  },
};

export function kolumnDef(lista, [name, displayName]) {
  return (lista.langa || []).includes(name) ? lang(name, displayName) : text(name, displayName);
}

// Bilder vars filnamn inte börjar med personens namn
export const BILD_UNDANTAG = { 'matthew nowachek': 'Matthew Novachek  VT26.jpg' };
