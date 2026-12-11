// Håller listan Kurser i takt med PDF:erna i Katalogdata › Kursplaner.
//  - kurs med kursplan i mappen  -> Används = Ja (om synken själv dolt den förut)
//  - kurs utan kursplan i mappen -> Används = Nej (raden raderas aldrig)
//  - kursplan utan rad i listan  -> ny rad med kurskod och namn ur filnamnet
// En rad som någon dolt för hand (Används = Nej utan synkens markering) lämnas som den är.
export const MARKERING = '[Dold: ingen kursplan i mappen]';

const KOD = /^([A-Z]{2}\d{2,3}[A-Z]?)/;

export function kodFranFil(namn) {
  const m = String(namn || '').normalize('NFC').match(KOD);
  return m ? m[1] : null;
}

export function titelFranFil(namn) {
  let b = String(namn || '').normalize('NFC').replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim();
  b = b.replace(/\s+\d{2}\s*[–-]?\s*\d{2}\s*$/, '').trim();
  const t = b.replace(/^[A-Z]{2}\d{2,3}[A-Z]?\s*[-–:]?\s*/, '');
  return t.replace(/\s*[-–]?\s*\(?\s*(icke[\s-]?)?(språklig)\s*\)?\s*$/i, (_, icke) => `, ${icke ? 'icke-språklig' : 'språklig'}`);
}

// En kod per kurskod; kursplanen för senaste läsåret vinner
function planKoder(planer) {
  const ut = new Map();
  for (const p of planer) {
    const kod = kodFranFil(p.namn);
    if (!kod) continue;
    const ar = (String(p.namn).replace(/\.pdf$/i, '').match(/(\d{2})\s*[–-]?\s*(\d{2})\s*$/) || [])[1] || '00';
    if (!ut.has(kod) || ar > ut.get(kod).ar) ut.set(kod, { ar, titel: titelFranFil(p.namn) });
  }
  return ut;
}

const kodiRad = (titel) => (String(titel || '').toUpperCase().match(/[A-Z]{2}\d{2,3}[A-Z]?/g) || []);

// rader: [{ id, f: [11 kolumner i KURS_KOLUMNER-ordning] }]  planer: [{ namn }]
export function planeraSynk(rader, planer) {
  const koder = planKoder(planer);
  const harPlan = (k) => koder.has(k) || koder.has(`${k}S`) || (k.endsWith('S') && koder.has(k.slice(0, -1)));
  const tackta = new Set();
  const uppdatera = [];
  let dolda = 0, visade = 0;
  for (const r of rader) {
    const rk = kodiRad(r.f[0]);
    rk.forEach((k) => { tackta.add(k); tackta.add(k.replace(/S$/, '')); });
    if (!rk.length || rk.every((k) => /^FL/.test(k))) continue;
    const ok = rk.some(harPlan);
    const nej = /^nej/i.test(String(r.f[9] || '').trim());
    const kommentar = String(r.f[10] || '');
    const markerad = kommentar.includes(MARKERING);
    if (!ok && !nej) {
      uppdatera.push({ id: r.id, fields: { Anvands: 'Nej', Kommentar: kommentar ? `${MARKERING}\n${kommentar}` : MARKERING } });
      dolda++;
    } else if (ok && nej && markerad) {
      uppdatera.push({ id: r.id, fields: { Anvands: 'Ja', Kommentar: kommentar.replace(MARKERING, '').trim() } });
      visade++;
    }
  }
  const nya = [];
  for (const [kod, p] of [...koder].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (/^FL/.test(kod)) continue; // ledarkurserna (folkhögskola) hanteras av kurskatalogen och ligger inte i listan
    if (tackta.has(kod) || tackta.has(kod.replace(/S$/, ''))) continue;
    nya.push([kod, p.titel, '', '', '', '', '', '', '', 'Ja', 'Ny kurs från kursplanen. Fyll i nivå, block, veckor och hp.']);
  }
  return { uppdatera, nya, dolda, visade, planer: koder.size };
}
