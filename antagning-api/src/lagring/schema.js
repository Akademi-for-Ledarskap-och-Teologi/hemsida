// Listor och bibliotek som backend skapar på SharePoint-webbplatsen.
// Kolumnnamnen (name) är interna och får inte ändras när det finns data.
// Visningsnamnen (displayName) kan personalen ändra i SharePoint.

export const STATUSAR = [
  'Utkast',
  'Inskickad',
  'Under granskning',
  'Komplettering begärs',
  'Förantagen',
  'Antagen',
  'Reserv',
  'Ej antagen',
  'Återtagen',
];

// Statusar där sökanden får ett mejl när personalen sätter dem
export const MEJLSTATUSAR = ['Komplettering begärs', 'Antagen', 'Reserv', 'Ej antagen'];
// Statusar där sökanden inte längre kan ändra något
export const LASTA = ['Antagen', 'Reserv', 'Ej antagen', 'Återtagen'];
// Antagnas svar på erbjudandet (kolumnen Svar)
export const SVAR = { ja: 'Tackat ja', nej: 'Tackat nej' };
// En inloggning får ha högst så här många ansökningar som inte är färdigbehandlade
export const MAX_AKTIVA = 3;
// Utkast som inte skickats in raderas så här många dagar efter att de skapades
export const UTKAST_DAGAR = 30;

const text = (name, displayName, extra = {}) => ({ name, displayName, text: {}, ...(extra.indexed ? { indexed: true } : {}) });
const lang = (name, displayName) => ({ name, displayName, text: { allowMultipleLines: true, linesForEditing: 6 } });
const datum = (name, displayName) => ({ name, displayName, dateTime: { format: 'dateTime' } });
const bool = (name, displayName) => ({ name, displayName, boolean: {} });
const tal = (name, displayName) => ({ name, displayName, number: { decimalPlaces: 'one' } });
const val = (name, displayName, choices) => ({ name, displayName, choice: { allowTextEntry: false, choices, displayAs: 'dropDownMenu' } });

export const LISTOR = {
  utbud: {
    displayName: 'Utbud',
    description: 'Det som går att söka. En rad per kurs eller program och termin. Sökande ser bara rader som är publicerade och har öppen ansökan. Rader med Källa kommer från Excel-filen i Katalogdata/Utbud och skrivs över därifrån (utom ansökningsdatum som ändrats här).',
    columns: [
      text('Kurskod', 'Kurskod'),
      val('Utbildning', 'Utbildning', ['teologi', 'pastor', 'diakoni', 'mission', 'master', 'fristaende']),
      text('Termin', 'Termin'),
      text('Studieort', 'Studieort'),
      text('Studietakt', 'Studietakt'),
      tal('Hp', 'Högskolepoäng'),
      datum('Oppnar', 'Ansökan öppnar'),
      datum('Stanger', 'Ansökan stänger'),
      bool('Publicerad', 'Publicerad'),
      text('Kalla', 'Källa (fil)'),
    ],
  },
  ansokningar: {
    displayName: 'Ansokningar', // ASCII ger en enkel adress; visningsnamnet kan ändras i SharePoint
    description: 'Ansökningar från webbsidan. Ändra Status för att handlägga. Sökanden får mejl när status blir Komplettering begärs, Antagen, Reserv eller Ej antagen. Antagna tackar ja eller nej när de loggar in (kolumnen Svar).',
    columns: [
      text('AnvandarId', 'Användar-id', { indexed: true }),
      text('Epost', 'E-post'),
      text('Fornamn', 'Förnamn'),
      text('Efternamn', 'Efternamn'),
      text('Personnummer', 'Personnummer'),
      text('Telefon', 'Telefon'),
      text('Adress', 'Adress'),
      text('Postnummer', 'Postnummer'),
      text('Postort', 'Postort'),
      val('Utbildning', 'Utbildning', ['teologi', 'pastor', 'diakoni', 'mission', 'master', 'fristaende']),
      text('Termin', 'Termin'),
      lang('Val', 'Sökta kurser och program'),
      text('ValIds', 'Utbud-id'),
      text('Studieort', 'Studieort'),
      text('Studietakt', 'Studietakt'),
      lang('Ovrigt', 'Övrigt från sökanden'),
      val('Status', 'Status', STATUSAR),
      datum('Inskickad', 'Inskickad'),
      lang('Meddelande', 'Meddelande till sökanden'),
      text('Dokument', 'Dokument'),
      text('MejladStatus', 'Senast mejlad status'),
      datum('SvarSkickatDatum', 'Senaste mejl skickat'),
      val('Svar', 'Svar från antagen', ['Tackat ja', 'Tackat nej']),
      datum('SvarDatum', 'Svarade'),
    ],
  },
};

// ---------- Kurskatalogen ----------
// Kolumnordningen är densamma som i de gamla Google-arken, så att katalogen kan
// läsa raderna som förut. Title (visas som Rubrik) är första kolumnen.
export const KURS_KOLUMNER = [
  ['Title', 'Kurskoder'], ['Kursnamn', 'Kursnamn'], ['Niva', 'Nivå'], ['Block', 'Block'],
  ['FranVecka', 'Från vecka'], ['TillVecka', 'Till vecka'], ['Veckodag', 'Veckodag'], ['Hp', 'hp'],
  ['Studietakt', 'Studietakt'], ['Anvands', 'Används'], ['Kommentar', 'Kommentar'],
];
export const TEXT_KOLUMNER = [
  ['Title', 'ID (ändra inte)'], ['Programnamn', 'Programnamn'], ['Inledningsfraga', 'Inledningsfråga'],
  ['Rubrik1', 'Rubrik text 1'], ['Text1', 'Text 1'], ['Rubrik2', 'Rubrik text 2'], ['Text2', 'Text 2'],
  ['Faktarad', 'Faktarad'], ['Farg', 'Färg'], ['Textfarg', 'Textfärg'], ['Bild', 'Bild (länk)'],
  ['Lank1', 'Länk 1'], ['Lanktext1', 'Länktext 1'], ['Lank2', 'Länk 2'], ['Lanktext2', 'Länktext 2'],
  ['Knapptext', 'Knapptext (lägg till i planen)'], ['Kurskoder', 'Kurskoder'],
];
const LANGA = ['Inledningsfraga', 'Text1', 'Text2', 'Kommentar'];
const kolumn = ([name, displayName]) => (LANGA.includes(name) ? lang(name, displayName) : text(name, displayName));

LISTOR.kurser = {
  displayName: 'Kurser',
  titel: 'Kurskoder',
  description: 'Kurskatalogens kurser: block, veckor, veckodag, hp och studietakt. Fylls i automatiskt från kursöversikten (PDF) i biblioteket Katalogdata. Rättningar för hand skrivs över nästa gång en ny översikt läses in. Sätt Används = Nej för att dölja en rad.',
  columns: KURS_KOLUMNER.slice(1).map(kolumn),
};
LISTOR.katalogtexter = {
  displayName: 'Katalogtexter',
  titel: 'ID (ändra inte)',
  description: 'Texter, färger, bilder och länkar för programmen i kurskatalogen. Tomma fält betyder att katalogens standardtext används. Raden INTRO är katalogens rubrik.',
  columns: TEXT_KOLUMNER.slice(1).map(kolumn),
};

export const BIBLIOTEK = {
  dokument: { displayName: 'Ansokningsdokument', description: 'Dokument som sökande laddat upp. En mapp per ansökan.' },
  katalogdata: { displayName: 'Katalogdata', description: 'Kurskatalogens underlag. Lägg kursöversikten (PDF) i mappen Kursoversikt – den nyaste visas på hemsidan och läses in i listan Kurser. Kursplanerna (PDF, filnamnet börjar med kurskoden) ligger i mappen Kursplaner, gärna i undermappar per ämne.' },
};
// Mappar och filer i Katalogdata
export const KATALOG = { pdfMapp: 'Kursoversikt', importfil: 'kursoversikt.json', inlastaMapp: 'Inlasta', kursplanMapp: 'Kursplaner', utbudMapp: 'Utbud' };
