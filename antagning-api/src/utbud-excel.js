// Utbudet styrs av Excel-filen "Utbud och instruktioner" (fliken "Översikt sökbara kurser & prgm").
// Filen ligger i Katalogdata/Utbud. Varje rad blir en rad i listan Utbud per markerad ort.
// Raderna matchas på kurskod + termin, så att id:n (som ansökningarna pekar på) ligger kvar.

const ORTER = [
  ['G', 'Göteborg', 'G'], ['J', 'Jönköping', 'J'], ['M', 'Malmö', 'M'], ['S', 'Stockholm', 'S'], ['Ö', 'Örebro', 'Ö'],
  ['Norr', 'Norr (hybrid)', 'NO'], ['Syd', 'Syd (hybrid)', 'SY'],
];
const ORTSNAMN = { G: 'Göteborg', J: 'Jönköping', M: 'Malmö', S: 'Stockholm', Ö: 'Örebro', C: 'Örebro', H: 'Hybrid', D: 'Distans' };

const UTBILDNING = [
  [/^(60TEO|180TP)/, 'teologi'], [/^180PP/, 'pastor'], [/^(MBV|MST)/, 'master'], [/^DT\b|^DT-/, 'diakoni'], [/^MT\b|^MT-/, 'mission'],
];

const rens = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const markerad = (s) => rens(s) !== '';

// "Översikt sökbara kurser och program ht26" -> "HT 2026"
export function terminFranRubrik(text) {
  const m = String(text).match(/\b(ht|vt)\s*-?\s*(\d{2}|\d{4})\b/i);
  if (!m) return '';
  const ar = m[2].length === 2 ? `20${m[2]}` : m[2];
  return `${m[1].toUpperCase()} ${ar}`;
}

// Datum som text (2026-08-24, 8/24/2026) eller Excel-serienummer -> YYYY-MM-DD
export function datum(v) {
  const s = rens(v);
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 864e5).toISOString().slice(0, 10);
  return '';
}

// values: tabellen som rader av celler (text). Returnerar raderna som de ska stå i listan Utbud.
export function tolkaUtbud(values) {
  const rader = values.map((r) => r.map(rens));
  const termin = terminFranRubrik(rader.slice(0, 5).flat().find((c) => /sökbara kurser/i.test(c)) || '');
  const hi = rader.findIndex((r) => r.some((c) => /^kurs-?\s*\/?\s*programkod/i.test(c)));
  if (hi < 0) throw new Error('Hittar inte rubrikraden (Kurs-/programkod)');
  const h = rader[hi];
  const kol = (re) => h.findIndex((c) => re.test(c));
  const k = {
    kod: kol(/programkod/i), namn: kol(/^namn/i), hd: kol(/^h\s*\/\s*d$/i), start: kol(/^startdatum/i), slut: kol(/^slutdatum/i),
    rubrik: kol(/^rubrik/i), publ: kol(/^publicerad/i),
  };
  const orter = ORTER.map(([rub, namn, bokstav]) => ({ i: h.findIndex((c) => c === rub), namn, bokstav })).filter((o) => o.i >= 0);
  if (k.kod < 0 || k.namn < 0) throw new Error('Rubrikraden saknar kurskod eller namn');

  const ut = [];
  for (const r of rader.slice(hi + 1)) {
    const kod = rens(r[k.kod]).replace(/\s+/g, '');
    const namn = rens(r[k.namn]);
    if (!kod || !namn || !/^[0-9A-ZÅÄÖ]{2,}/i.test(kod)) continue;
    const bas = kod.replace(/-[A-ZÅÄÖ]{1,2}$/i, '');
    const utbildning = (UTBILDNING.find(([re]) => re.test(bas)) || [null, 'fristaende'])[1];
    const takt = (rens(r[k.rubrik]).match(/studietakt:?\s*(.+)$/i) || [])[1] || '';
    const hpM = namn.match(/(\d+(?:,\d+)?)\s*hp/i) || bas.match(/^(\d{2,3})[A-Z]/) || bas.match(/(\d{3})$/);
    const hp = hpM ? Number(hpM[1].replace(',', '.')) : null;
    const gemensamt = {
      utbildning, termin, studietakt: takt, hp,
      publicerad: k.publ >= 0 && markerad(r[k.publ]),
      start: k.start >= 0 ? datum(r[k.start]) : '', slut: k.slut >= 0 ? datum(r[k.slut]) : '',
    };
    const valdaOrter = orter.filter((o) => markerad(r[o.i]));
    const hd = k.hd >= 0 ? rens(r[k.hd]).toUpperCase() : '';
    if (/-X$/i.test(kod) && valdaOrter.length) {
      // En rad per ort: AA101P-X -> AA101P-G, "(ort)" -> "(Göteborg)"
      for (const o of valdaOrter) {
        const ortsnamn = o.namn.replace(' (hybrid)', '');
        ut.push({ ...gemensamt, kurskod: `${bas}-${o.bokstav}`, studieort: o.namn,
          namn: namn.replace(/\((ort|Norr\/Syd)\)/i, `(${ortsnamn})`) });
      }
    } else {
      const bokstav = (kod.match(/-([A-ZÅÄÖ])$/i) || [])[1]?.toUpperCase();
      const studieort = valdaOrter.length === 1 ? valdaOrter[0].namn : ORTSNAMN[hd] || ORTSNAMN[bokstav] || (hd ? 'Hybrid' : '');
      ut.push({ ...gemensamt, kurskod: kod, studieort, namn });
    }
  }
  return { termin, rader: ut };
}

// Standarddatum för ansökan om filen inte anger några: HT öppnar 15 mars, VT 15 oktober.
export function ansokningsdatum(termin, { oppnar = { HT: '03-15', VT: '10-15' }, stanger = { HT: '04-15', VT: '11-15' } } = {}) {
  const m = termin.match(/^(HT|VT) (\d{4})$/);
  if (!m) return { oppnar: null, stanger: null };
  const ar = Number(m[2]) - (m[1] === 'VT' ? 1 : 0); // VT 2027 söks hösten 2026
  const tid = (md, klock) => new Date(`${ar}-${md}T${klock}+01:00`).toISOString();
  return { oppnar: tid(oppnar[m[1]], '00:00:00'), stanger: tid(stanger[m[1]], '23:59:59') };
}

// Jämför med listan Utbud. Rader från filen matchas på kurskod + termin.
// Rader som filen lagt in tidigare (källa satt) men som inte längre finns avpubliceras. Handskrivna rader rörs inte.
export function planeraUtbud(fran, befintliga, datumFor = ansokningsdatum) {
  const nyckel = (u) => `${u.kurskod}|${u.termin}`;
  const finns = new Map(befintliga.map((u) => [nyckel(u), u]));
  const nya = [], uppdatera = [], dolj = [];
  const sedda = new Set();
  for (const r of fran) {
    const { oppnar, stanger } = datumFor(r.termin);
    const mal = { namn: r.namn, kurskod: r.kurskod, utbildning: r.utbildning, termin: r.termin, studieort: r.studieort,
      studietakt: r.studietakt, hp: r.hp, oppnar, stanger, publicerad: r.publicerad, kalla: r.kalla };
    const k = nyckel(r);
    if (sedda.has(k)) continue;
    sedda.add(k);
    const b = finns.get(k);
    if (!b) { nya.push(mal); continue; }
    const andrat = ['namn', 'utbildning', 'studieort', 'studietakt', 'hp', 'publicerad']
      .filter((f) => (b[f] ?? '') !== (mal[f] ?? ''));
    // Källan sätts när raden tas över av filen (filnamnet får ändras utan att något skrivs)
    if (!b.kalla) andrat.push('kalla');
    // Datum som personalen ändrat i listan skrivs inte över
    if (!b.oppnar) andrat.push('oppnar');
    if (!b.stanger) andrat.push('stanger');
    if (andrat.length) uppdatera.push({ id: b.id, andringar: Object.fromEntries(andrat.map((f) => [f, mal[f]])) });
  }
  for (const b of befintliga) {
    if (b.kalla && !sedda.has(nyckel(b)) && b.publicerad) dolj.push(b.id);
  }
  return { nya, uppdatera, dolj };
}
