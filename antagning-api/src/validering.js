// Kontroll av allt som kommer från webbsidan. Lita aldrig på webbläsaren.

export class Ogiltigt extends Error {
  constructor(meddelande, falt) { super(meddelande); this.falt = falt; }
}

// Tar bort styrtecken och begränsar längden
export function rensa(v, max = 200) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

function luhn(siffror) {
  let summa = 0;
  for (let i = 0; i < siffror.length; i++) {
    let d = Number(siffror[i]) * (i % 2 === 0 ? 2 : 1);
    if (d > 9) d -= 9;
    summa += d;
  }
  return summa % 10 === 0;
}

// Godtar ÅÅÅÅMMDD-XXXX, ÅÅMMDD-XXXX och samordningsnummer. Returnerar ÅÅÅÅMMDD-XXXX.
export function personnummer(v, nu = new Date()) {
  const s = rensa(v, 20).replace(/[\s]/g, '');
  const m = s.match(/^(\d{2})?(\d{2})(\d{2})(\d{2})[-+]?(\d{4})$/);
  if (!m) throw new Ogiltigt('Skriv personnumret som ÅÅÅÅMMDD-XXXX.', 'personnummer');
  let [, sekel, aa, mm, dd, sista] = m;
  if (!sekel) {
    const ar = nu.getFullYear() % 100;
    sekel = Number(aa) > ar || s.includes('+') ? String(Math.floor(nu.getFullYear() / 100) - 1) : String(Math.floor(nu.getFullYear() / 100));
  }
  const dag = Number(dd) > 60 ? Number(dd) - 60 : Number(dd); // samordningsnummer
  const datum = new Date(Date.UTC(Number(sekel + aa), Number(mm) - 1, dag));
  if (datum.getUTCMonth() !== Number(mm) - 1 || datum.getUTCDate() !== dag || datum > nu) {
    throw new Ogiltigt('Personnumret har ett datum som inte finns.', 'personnummer');
  }
  if (!luhn(aa + mm + dd + sista)) throw new Ogiltigt('Personnumret stämmer inte. Kontrollera de fyra sista siffrorna.', 'personnummer');
  return `${sekel}${aa}${mm}${dd}-${sista}`;
}

export function fodelsedatum(v) {
  const s = rensa(v, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new Ogiltigt('Skriv födelsedatum som ÅÅÅÅ-MM-DD.', 'personnummer');
  return s;
}

export function telefon(v) {
  const s = rensa(v, 30);
  if (s && !/^\+?[\d\s\-()]{6,30}$/.test(s)) throw new Ogiltigt('Telefonnumret ser inte rätt ut.', 'telefon');
  return s;
}

export function postnummer(v) {
  const s = rensa(v, 12);
  if (s && !/^[A-Za-z0-9\s-]{3,12}$/.test(s)) throw new Ogiltigt('Postnumret ser inte rätt ut.', 'postnummer');
  return s;
}

// Tillåtna filer: PDF, JPG och PNG. Typen avgörs av filens innehåll, inte av namnet.
const FILTYPER = [
  { mime: 'application/pdf', ext: 'pdf', magi: [0x25, 0x50, 0x44, 0x46, 0x2d] },
  { mime: 'image/png', ext: 'png', magi: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: 'image/jpeg', ext: 'jpg', magi: [0xff, 0xd8, 0xff] },
];

export function filtyp(data) {
  return FILTYPER.find((t) => t.magi.every((b, i) => data[i] === b)) || null;
}

export function filnamn(namn, ext) {
  let bas = rensa(namn, 200).split(/[\/\\]/).pop().replace(/\.[A-Za-z0-9]{1,5}$/, '');
  bas = bas.normalize('NFC').replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^[.\s]+/, '').slice(0, 80) || 'dokument';
  return `${bas}.${ext}`;
}
