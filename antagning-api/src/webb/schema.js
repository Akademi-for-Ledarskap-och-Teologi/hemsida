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
