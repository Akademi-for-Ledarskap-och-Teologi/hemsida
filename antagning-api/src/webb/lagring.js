// Läser och skriver hemsidans innehåll på SharePoint-webbplatsen Hemsida via Microsoft Graph.
// Webbplatsen anges bara av appinställningen SP_WEBB_SITE_ID.
import { graph, GraphFel } from '../graph.js';
import { config } from '../config.js';
import { LISTOR, BIBLIOTEK, MAPPAR, UNDERMAPPAR, STARTKALLOR, kolumnDef } from './schema.js';
import { franArk, franIps } from './start.js';

const site = () => `/sites/${config.spWebbSiteId}`;
const cache = new Map();
const iOrdning = (a, b) => Number(a.id) - Number(b.id);
const enc = (s) => String(s).split('/').map(encodeURIComponent).join('/');
const saknas = (e) => e instanceof GraphFel && (e.status === 404 || e.status === 400);

async function listId(displayName) {
  if (cache.has(displayName)) return cache.get(displayName);
  const svar = await graph('GET', `${site()}/lists?$select=id,name,displayName&$top=200`);
  const lista = svar.value.find((l) => l.displayName === displayName || l.name === displayName);
  if (!lista) throw new Error(`Listan ${displayName} finns inte på Hemsida. Kör /api/drift/installera-webb.`);
  cache.set(displayName, lista.id);
  return lista.id;
}

async function driveId() {
  if (cache.has('drive')) return cache.get('drive');
  const d = await graph('GET', `${site()}/lists/${await listId(BIBLIOTEK.displayName)}/drive?$select=id`);
  cache.set('drive', d.id);
  return d.id;
}

async function allaRader(lista) {
  let url = `${site()}/lists/${await listId(lista.displayName)}/items?expand=fields&$top=500`;
  const ut = [];
  while (url) { const s = await graph('GET', url); ut.push(...s.value); url = s['@odata.nextLink']; }
  return ut.sort(iOrdning);
}

async function barn(drive, id) {
  const ut = [];
  let url = `/drives/${drive}/items/${id}/children?$select=id,name,size,lastModifiedDateTime,file,folder&$expand=listItem($select=id;$expand=fields($select=Title))&$top=999`;
  while (url) { const s = await graph('GET', url); ut.push(...s.value); url = s['@odata.nextLink']; }
  return ut;
}

const tillFil = (f, mapp) => ({
  id: f.id, namn: f.name, mime: f.file?.mimeType || '', storlek: f.size, andrad: f.lastModifiedDateTime,
  rubrik: f.listItem?.fields?.Title || '', mapp,
});

export const webb = {
  // Raderna i en lista, med rubrikraden först (som CSV-exporten av de gamla arken)
  async rader(nyckel) {
    const lista = LISTOR[nyckel];
    let kolumner = lista.kolumner;
    if (lista.dynamisk) {
      const alla = (await graph('GET', `${site()}/lists/${await listId(lista.displayName)}/columns?$select=name,displayName,columnGroup,hidden,readOnly`)).value;
      const kanda = new Set(kolumner.map(([n]) => n));
      const egna = alla.filter((c) => c.columnGroup === 'Custom Columns' && !c.hidden && !c.readOnly && !kanda.has(c.name));
      // Nya kolumner läggs före Profilsida och Bild, så att de räknas som arbetslag
      const slut = kolumner.filter(([n]) => n === 'Profilsida' || n === 'Bild');
      kolumner = kolumner.filter((k) => !slut.includes(k)).concat(egna.map((c) => [c.name, c.displayName]), slut);
    }
    const rader = (await allaRader(lista)).map((r) => kolumner.map(([n]) => (r.fields[n] == null ? '' : String(r.fields[n]))));
    return [kolumner.map(([, rubrik]) => rubrik), ...rader];
  },

  // Filerna i en mapp i Webbfiler. Undermappar (ett lager) kommer med, med mappnamnet i "mapp".
  async filer(mappNamn) {
    const drive = await driveId();
    let mapp;
    try { mapp = await graph('GET', `/drives/${drive}/root:/${enc(mappNamn)}?$select=id`); } catch (e) { if (saknas(e)) return []; throw e; }
    const rot = await barn(drive, mapp.id);
    const ut = rot.filter((f) => f.file).map((f) => tillFil(f, ''));
    for (const fo of rot.filter((f) => f.folder)) ut.push(...(await barn(drive, fo.id)).filter((f) => f.file).map((f) => tillFil(f, fo.name)));
    return ut.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  },

  // En fil i Webbfiler (bara där). bredd > 0 ger en nedskalad bild i stället för originalet.
  async fil(id, bredd = 0) {
    if (!/^[A-Z0-9!]{10,64}$/i.test(id)) return null;
    const drive = await driveId();
    let f;
    try { f = await graph('GET', `/drives/${drive}/items/${id}?$select=id,name,size,file,lastModifiedDateTime`); } catch (e) { if (saknas(e)) return null; throw e; }
    if (!f.file) return null;
    let res;
    if (bredd && /^image\//.test(f.file.mimeType || '')) {
      try {
        res = await graph('GET', `/drives/${drive}/items/${f.id}/thumbnails/0/c${bredd}x${bredd * 4}/content`, { raw: true });
        return { namn: f.name, mime: res.headers.get('content-type') || 'image/jpeg', andrad: f.lastModifiedDateTime, data: Buffer.from(await res.arrayBuffer()) };
      } catch (e) { if (!saknas(e)) throw e; }   // ingen miniatyr: skicka originalet
    }
    res = await graph('GET', `/drives/${drive}/items/${f.id}/content`, { raw: true });
    return { namn: f.name, mime: f.file.mimeType || 'application/octet-stream', andrad: f.lastModifiedDateTime, data: Buffer.from(await res.arrayBuffer()) };
  },

  // Skapar listor, kolumner, biblioteket och mapparna som saknas, och lägger in startdata i tomma listor.
  async installera() {
    const logg = [];
    const befintliga = (await graph('GET', `${site()}/lists?$select=id,name,displayName&$top=200`)).value;
    const hitta = (namn) => befintliga.find((l) => l.displayName === namn || l.name === namn);
    for (const [nyckel, lista] of Object.entries(LISTOR)) {
      let l = hitta(lista.displayName);
      if (!l) {
        l = await graph('POST', `${site()}/lists`, { json: { displayName: lista.displayName, description: lista.description, list: { template: 'genericList' } } });
        logg.push(`Skapade listan ${lista.displayName}`);
      }
      cache.set(lista.displayName, l.id);
      const finns = (await graph('GET', `${site()}/lists/${l.id}/columns?$select=id,name,displayName`)).value;
      for (const k of lista.kolumner.slice(1)) {
        if (finns.some((c) => c.name === k[0])) continue;
        await graph('POST', `${site()}/lists/${l.id}/columns`, { json: kolumnDef(lista, k) });
        logg.push(`La till ${lista.displayName}.${k[0]}`);
      }
      const titel = finns.find((c) => c.name === 'Title');
      if (titel && titel.displayName !== lista.kolumner[0][1]) {
        await graph('PATCH', `${site()}/lists/${l.id}/columns/${titel.id}`, { json: { displayName: lista.kolumner[0][1] } });
        logg.push(`Döpte om Title till ${lista.kolumner[0][1]} i ${lista.displayName}`);
      }
      // Första gången: innehållet från den gamla Google-källan
      const tom = !(await graph('GET', `${site()}/lists/${l.id}/items?$top=1&$select=id`)).value.length;
      if (tom && STARTKALLOR[nyckel]) {
        const res = await fetch(STARTKALLOR[nyckel], { redirect: 'follow' });
        if (!res.ok) throw new Error(`Kunde inte läsa ${STARTKALLOR[nyckel]}: ${res.status}`);
        const start = nyckel === 'ips' ? franIps(await res.json()) : franArk(nyckel, await res.text());
        for (const rad of start) {
          const fields = Object.fromEntries(lista.kolumner.map(([n], i) => [n, String(rad[i] ?? '')]).filter(([, v]) => v !== ''));
          await graph('POST', `${site()}/lists/${l.id}/items`, { json: { fields } });
        }
        logg.push(`La in ${start.length} rader i ${lista.displayName} från Google`);
      }
    }
    let bibl = hitta(BIBLIOTEK.displayName);
    if (!bibl) {
      bibl = await graph('POST', `${site()}/lists`, { json: { displayName: BIBLIOTEK.displayName, description: BIBLIOTEK.description, list: { template: 'documentLibrary' } } });
      logg.push(`Skapade biblioteket ${BIBLIOTEK.displayName}`);
    }
    cache.set(BIBLIOTEK.displayName, bibl.id);
    cache.delete('drive');
    const drive = await driveId();
    const skapaMapp = async (forälder, namn, sokvag) => {
      try { return await graph('GET', `/drives/${drive}/root:/${enc(sokvag)}?$select=id`); } catch (e) { if (!saknas(e)) throw e; }
      logg.push(`Skapade mappen ${sokvag}`);
      return graph('POST', `/drives/${drive}/items/${forälder}/children`, { json: { name: namn, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } });
    };
    const rot = await graph('GET', `/drives/${drive}/root?$select=id`);
    for (const [nyckel, namn] of Object.entries(MAPPAR)) {
      const m = await skapaMapp(rot.id, namn, namn);
      for (const under of UNDERMAPPAR[nyckel] || []) await skapaMapp(m.id, under, `${namn}/${under}`);
    }
    return logg.length ? logg : ['Allt fanns redan'];
  },
};

export function sattWebbLagring(l) { Object.assign(webb, l); }
