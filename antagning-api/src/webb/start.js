// Gör om innehållet i de gamla Google-källorna till rader i SharePoint-listornas kolumnordning.
import { LISTOR, BILD_UNDANTAG } from './schema.js';

export function parseCSV(t) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const n = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// CSV med rubrikrad -> rader i listans kolumnordning (kolumnerna matchas på rubriken)
export function franArk(nyckel, csv) {
  const lista = LISTOR[nyckel];
  const [huvud, ...data] = parseCSV(csv);
  const index = lista.kolumner.map(([, rubrik]) => huvud.findIndex((h) => n(h) === n(rubrik)));
  const rader = data.filter((r) => r.some((c) => String(c).trim())).map((r) => index.map((i) => (i >= 0 ? String(r[i] ?? '').trim() : '')));
  if (nyckel === 'personal') {
    const bild = lista.kolumner.findIndex(([k]) => k === 'Bild');
    for (const r of rader) r[bild] = BILD_UNDANTAG[n(r[0])] || '';   // tomt = bilden som börjar med namnet
  }
  return rader;
}

// Apps Script-katalogen för IPS -> rader
export function franIps(katalog) {
  const rader = [];
  for (const s of katalog.series || []) for (const i of s.items || []) {
    rader.push([i.title || '', i.file || '', s.name, i.nr ?? '', i.subtitle || '', i.authors || '', i.year ?? '', i.isbn || '', i.buy || '', i.note || '', i.nyutgava ? 'Ja' : 'Nej', i.toc || '']);
  }
  return rader;
}
