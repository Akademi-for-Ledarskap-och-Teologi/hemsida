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

const text = (name, displayName, extra = {}) => ({ name, displayName, text: {}, ...(extra.indexed ? { indexed: true } : {}) });
const lang = (name, displayName) => ({ name, displayName, text: { allowMultipleLines: true, linesForEditing: 6 } });
const datum = (name, displayName) => ({ name, displayName, dateTime: { format: 'dateTime' } });
const bool = (name, displayName) => ({ name, displayName, boolean: {} });
const tal = (name, displayName) => ({ name, displayName, number: { decimalPlaces: 'one' } });
const val = (name, displayName, choices) => ({ name, displayName, choice: { allowTextEntry: false, choices, displayAs: 'dropDownMenu' } });

export const LISTOR = {
  utbud: {
    displayName: 'Utbud',
    description: 'Det som går att söka. En rad per kurs eller program och termin. Sökande ser bara rader som är publicerade och har öppen ansökan.',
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
    ],
  },
  ansokningar: {
    displayName: 'Ansokningar', // ASCII ger en enkel adress; visningsnamnet kan ändras i SharePoint
    description: 'Ansökningar från webbsidan. Ändra Status för att handlägga. Sökanden får mejl när status blir Komplettering begärs, Antagen, Reserv eller Ej antagen.',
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
    ],
  },
};

export const BIBLIOTEK = { dokument: { displayName: 'Ansokningsdokument', description: 'Dokument som sökande laddat upp. En mapp per ansökan.' } };
