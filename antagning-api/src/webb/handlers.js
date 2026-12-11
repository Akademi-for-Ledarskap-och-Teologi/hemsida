// Öppna anrop för hemsidans innehåll (inga personuppgifter utöver det som redan visas på altutbildning.se).
import { webb } from './lagring.js';
import { MAPPAR, LISTOR } from './schema.js';

const CACHE_MS = 5 * 60 * 1000;
const cache = new Map();
export function tomWebbCache() { cache.clear(); }
async function cachad(nyckel, fn) {
  const c = cache.get(nyckel);
  if (c && Date.now() - c.tid < CACHE_MS) return c.data;
  const data = await fn();
  cache.set(nyckel, { tid: Date.now(), data });
  return data;
}
const ok = (jsonBody) => ({ status: 200, jsonBody, headers: { 'cache-control': 'public, max-age=300' } });
const fel = (status, meddelande) => ({ status, jsonBody: { fel: meddelande }, headers: { 'cache-control': 'no-store' } });

export const norm = (s) => String(s || '').normalize('NFC').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const apiBas = (request) => { const u = new URL(request.url); return `${u.origin}/api`; };
export const filUrl = (bas, id, bredd) => `${bas}/webb/fil/${encodeURIComponent(id)}${bredd ? `?w=${bredd}` : ''}`;

// Filnamn (med eller utan filändelse) -> fil-id
export function namnKarta(filer) {
  const m = {};
  for (const f of filer) { m[norm(f.namn)] = f.id; m[norm(f.namn.replace(/\.[a-z0-9]+$/i, ''))] = f.id; }
  return m;
}

// Byter filnamn i en bildkolumn mot en adress till bilden. Fullständiga länkar lämnas som de är.
export function lankaBilder(rader, kolumn, karta, bas, bredd) {
  return rader.map((r, i) => {
    if (!i) return r;
    const v = String(r[kolumn] || '').trim();
    if (!v || /^https?:\/\//i.test(v)) return r;
    const id = karta[norm(v)];
    const ny = r.slice(); ny[kolumn] = id ? filUrl(bas, id, bredd) : ''; return ny;
  });
}

// Tom bildkolumn: bilden vars filnamn börjar med personens namn ("Anna Ek VT26.jpg")
export function bildEfterNamn(rader, kol, filer) {
  return rader.map((r, i) => {
    if (!i || String(r[kol] || '').trim() || !r[0]) return r;
    const namn = norm(r[0]);
    const f = filer.find((x) => norm(x.namn) === namn || norm(x.namn).startsWith(namn + ' '));
    if (!f) return r;
    const ny = r.slice(); ny[kol] = f.namn; return ny;
  });
}

const LISTNAMN = { personal: 'personal', forskning: 'forskningstexter', kontakt: 'kontakt', gradientbilder: 'gradientbilder', utbildning: 'utbildningstexter' };

export async function hamtaLista(request, context) {
  const nyckel = LISTNAMN[request.params?.lista];
  if (!nyckel) return fel(404, 'Finns inte.');
  try {
    const bas = apiBas(request);
    const data = await cachad(`lista:${nyckel}`, async () => {
      let rader = await webb.rader(nyckel);
      if (nyckel === 'personal') {
        const kol = rader[0].indexOf('Bild');
        const bilder = await webb.filer(MAPPAR.personalbilder);
        rader = lankaBilder(bildEfterNamn(rader, kol, bilder), kol, namnKarta(bilder), bas, 700);
      }
      if (nyckel === 'gradientbilder') rader = lankaBilder(rader, 2, namnKarta(await webb.filer(MAPPAR.gradientbilder)), bas, 2000);
      if (nyckel === 'utbildningstexter') rader = lankaBilder(rader, rader[0].indexOf('Bild (filnamn i mappen Gradientbilder, eller bildlänk)'), namnKarta(await webb.filer(MAPPAR.gradientbilder)), bas, 1200);
      return { rader };
    });
    return ok(data);
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta innehållet just nu.');
  }
}

// Filerna i en mapp, i samma form som Drive-API:ts files-svar
const FILMAPPAR = { uppsatser: MAPPAR.uppsatser, forskning: MAPPAR.forskning };
export async function hamtaFiler(request, context) {
  const mapp = FILMAPPAR[request.params?.mapp];
  if (!mapp) return fel(404, 'Finns inte.');
  try {
    const bas = apiBas(request);
    const data = await cachad(`filer:${mapp}`, async () => ({
      files: (await webb.filer(mapp)).map((f) => ({ id: `sp:${f.id}`, name: f.namn, mimeType: f.mime, description: f.rubrik, mapp: f.mapp, url: filUrl(bas, f.id) })),
    }));
    return ok(data);
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta filerna just nu.');
  }
}

const BREDDER = [200, 400, 700, 1000, 1500, 2000];
export async function hamtaFil(request, context) {
  const id = String(request.params?.id || '').replace(/^sp:/, '');
  const w = Number(request.query?.get?.('w')) || 0;
  const bredd = w ? BREDDER.find((b) => b >= w) || 2000 : 0;
  try {
    const f = await webb.fil(id, bredd);
    if (!f) return fel(404, 'Filen finns inte.');
    const namn = f.namn.replace(/[^\w.\- ]/g, '_');
    const nedladdning = request.query?.get?.('ladda') === '1';
    return {
      status: 200, body: f.data,
      headers: {
        'content-type': f.mime, 'cache-control': 'public, max-age=3600',
        'content-disposition': `${nedladdning ? 'attachment' : 'inline'}; filename="${namn}"; filename*=UTF-8''${encodeURIComponent(f.namn)}`,
        ...(f.andrad ? { 'last-modified': new Date(f.andrad).toUTCString() } : {}),
      },
    };
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta filen just nu.');
  }
}

// ---------- IPS-publikationer: PDF:erna i mappen + uppgifterna i listan ----------
export function franFilnamn(namn) {
  const base = String(namn || '').replace(/\.pdf$/i, '');
  const nr = base.match(/^0*(\d+)/);
  const t = base.replace(/^\d+[-_]/, '').replace(/[-_](e-?book|ebook|e-bok|ips[-_]forapport(er)?|nyutgava|\d+)$/ig, '').replace(/[-_]+/g, ' ').trim();
  const ar = base.match(/\b((?:19|20)\d{2})\b/);
  return { nr: nr ? Number(nr[1]) : null, title: t.charAt(0).toUpperCase() + t.slice(1), subtitle: '', authors: '', year: ar ? Number(ar[1]) : null, note: '' };
}

export function byggIps(filer, rader, bas) {
  const [rubriker, ...data] = rader;
  const kol = Object.fromEntries(LISTOR.ips.kolumner.map(([n], i) => [n, i]));
  void rubriker;
  const perFil = {};
  for (const r of data) if (r[kol.Fil]) perFil[norm(r[kol.Fil])] = r;
  const serier = new Map();
  for (const f of filer.filter((x) => x.mapp && /\.pdf$/i.test(x.namn))) {
    const r = perFil[norm(f.namn)] || perFil[norm(f.namn.replace(/\.pdf$/i, ''))];
    const g = (n) => (r ? String(r[kol[n]] || '').trim() : '');
    const tal = (n) => (g(n) ? Number(g(n).replace(/\D/g, '')) || null : null);
    const item = r ? {
      nr: tal('Nr'), title: g('Title'), subtitle: g('Undertitel'), authors: g('Forfattare'), year: tal('Ar'), isbn: g('ISBN') || null,
      note: g('Om'), nyutgava: /^(ja|yes|1|true)/i.test(g('Nyutgava')), toc: g('Innehall'), ...(g('Kop') ? { buy: g('Kop') } : {}),
    } : franFilnamn(f.namn);
    if (!item.title) Object.assign(item, { title: franFilnamn(f.namn).title });
    if (!serier.has(f.mapp)) serier.set(f.mapp, { name: f.mapp, description: '', items: [] });
    serier.get(f.mapp).items.push({ id: `sp:${f.id}`, file: f.namn, ...item, pdf: filUrl(bas, f.id), dl: `${filUrl(bas, f.id)}?ladda=1` });
  }
  const series = [...serier.values()].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
  series.forEach((s) => s.items.sort((a, b) => (a.nr ?? 999) - (b.nr ?? 999)));
  return { updated: new Date().toISOString(), series };
}

export async function hamtaIps(request, context) {
  try {
    const bas = apiBas(request);
    const data = await cachad('ips', async () => byggIps(await webb.filer(MAPPAR.ips), await webb.rader('ips'), bas));
    return ok(data);
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta publikationerna just nu.');
  }
}

export async function installeraWebb(request, context) {
  try {
    const logg = await webb.installera();
    tomWebbCache();
    return { status: 200, jsonBody: { logg } };
  } catch (e) {
    context?.error?.(e);
    return { status: 500, jsonBody: { fel: String(e.message || e) } };
  }
}
