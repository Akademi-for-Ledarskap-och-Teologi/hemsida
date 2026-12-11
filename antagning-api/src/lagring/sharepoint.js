// Lagring i en SharePoint-webbplats via Microsoft Graph.
// Webbplatsen anges bara av appinställningen SP_SITE_ID. Byt den för att flytta
// verktyget till en annan webbplats (appen behöver då skrivrätt där, se instruktionen).
import { graph, laddaUpp, GraphFel } from '../graph.js';
import { config } from '../config.js';
import { LISTOR, BIBLIOTEK, KURS_KOLUMNER, TEXT_KOLUMNER, KATALOG } from './schema.js';
import { readFile } from 'node:fs/promises';
import { utbudFranFalt, faltFranUtbud, ansokanFranFalt, faltFranAnsokan } from './modell.js';

const site = () => `/sites/${config.spSiteId}`;
const cache = new Map();

async function listId(nyckel) {
  if (cache.has(nyckel)) return cache.get(nyckel);
  const def = LISTOR[nyckel] || BIBLIOTEK[nyckel];
  const svar = await graph('GET', `${site()}/lists?$select=id,name,displayName&$top=200`);
  const lista = svar.value.find((l) => l.name === def.displayName);
  if (!lista) throw new Error(`Listan ${def.displayName} finns inte. Kör /api/admin/installera.`);
  cache.set(nyckel, lista.id);
  return lista.id;
}

async function driveId(nyckel = 'dokument') {
  if (cache.has(`drive:${nyckel}`)) return cache.get(`drive:${nyckel}`);
  const d = await graph('GET', `${site()}/lists/${await listId(nyckel)}/drive?$select=id`);
  cache.set(`drive:${nyckel}`, d.id);
  return d.id;
}

// Upp till 20 anrop i ett. Kastar om något av dem misslyckas.
async function batch(anrop) {
  for (let i = 0; i < anrop.length; i += 20) {
    // dependsOn gör att anropen körs i tur och ordning, så raderna får samma ordning som i underlaget
    const del = anrop.slice(i, i + 20).map((a, j) => ({ id: String(j), ...(j ? { dependsOn: [String(j - 1)] } : {}), ...a, ...(a.body ? { headers: { 'content-type': 'application/json' } } : {}) }));
    const svar = await graph('POST', '/$batch', { json: { requests: del } });
    const fel = svar.responses.filter((r) => r.status >= 300);
    if (fel.length) throw new GraphFel(fel[0].status, JSON.stringify(fel[0].body));
  }
}

const tillRad = (f, kolumner) => kolumner.map(([n]) => (f[n] == null ? '' : String(f[n])));
const tillFalt = (rad, kolumner) => Object.fromEntries(kolumner.map(([n], i) => [n, String(rad[i] ?? '')]));
const iOrdning = (a, b) => Number(a.id) - Number(b.id);

async function hittaFil(nyckel, sokvag, select = 'id,name,lastModifiedDateTime') {
  try {
    return await graph('GET', `/drives/${await driveId(nyckel)}/root:/${sokvag}?$select=${select}`);
  } catch (e) {
    if (e instanceof GraphFel && e.status === 404) return null;
    throw e;
  }
}

async function allaRader(nyckel, filter) {
  let url = `${site()}/lists/${await listId(nyckel)}/items?expand=fields&$top=500` + (filter ? `&$filter=${encodeURIComponent(filter)}` : '');
  const rader = [];
  while (url) {
    const svar = await graph('GET', url, { headers: { Prefer: 'HonorNonIndexedQueriesWarningMayFailRandomly' } });
    rader.push(...svar.value);
    url = svar['@odata.nextLink'];
  }
  return rader;
}

const odataStrang = (s) => `'${String(s).replace(/'/g, "''")}'`;

export const sharepoint = {
  async listaUtbud() {
    return (await allaRader('utbud')).map((r) => utbudFranFalt(r.id, r.fields));
  },

  // Excel-filerna i Katalogdata/Utbud, med första fliken (eller den som heter "...sökbara...") som text
  async utbudsfiler() {
    const d = await driveId('katalogdata');
    let barn;
    try {
      barn = (await graph('GET', `/drives/${d}/root:/${KATALOG.utbudMapp}:/children?$select=id,name,lastModifiedDateTime,file&$top=200`)).value;
    } catch (e) {
      if (e instanceof GraphFel && e.status === 404) return [];
      throw e;
    }
    const filer = [];
    for (const f of barn.filter((x) => x.file && /\.xlsx$/i.test(x.name) && !x.name.startsWith('~$'))) {
      const blad = (await graph('GET', `/drives/${d}/items/${f.id}/workbook/worksheets?$select=id,name,position`)).value
        .sort((a, b) => a.position - b.position);
      const ark = blad.find((b) => /sökbara/i.test(b.name)) || blad[0];
      const omr = await graph('GET', `/drives/${d}/items/${f.id}/workbook/worksheets/${encodeURIComponent(ark.id)}/usedRange(valuesOnly=true)?$select=text`);
      filer.push({ id: f.id, namn: f.name, andrad: f.lastModifiedDateTime, values: omr.text });
    }
    return filer;
  },

  async skrivUtbud({ nya, uppdatera, dolj }) {
    const lista = await listId('utbud');
    await batch([
      ...nya.map((u) => ({ method: 'POST', url: `${site()}/lists/${lista}/items`, body: { fields: faltFranUtbud(u) } })),
      ...uppdatera.map((u) => ({ method: 'PATCH', url: `${site()}/lists/${lista}/items/${u.id}/fields`, body: faltFranUtbud(u.andringar) })),
      ...dolj.map((id) => ({ method: 'PATCH', url: `${site()}/lists/${lista}/items/${id}/fields`, body: { Publicerad: false } })),
    ]);
  },

  async listaAnsokningar(anvandarId) {
    const rader = await allaRader('ansokningar', `fields/AnvandarId eq ${odataStrang(anvandarId)}`);
    return rader.map((r) => ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime, r.createdDateTime));
  },

  async allaAnsokningar() {
    return (await allaRader('ansokningar')).map((r) => ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime, r.createdDateTime));
  },

  async hamtaAnsokan(id) {
    try {
      const r = await graph('GET', `${site()}/lists/${await listId('ansokningar')}/items/${encodeURIComponent(id)}?expand=fields`);
      return ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime, r.createdDateTime);
    } catch (e) {
      if (e instanceof GraphFel && e.status === 404) return null;
      throw e;
    }
  },

  async skapaAnsokan(a) {
    const r = await graph('POST', `${site()}/lists/${await listId('ansokningar')}/items`, { json: { fields: faltFranAnsokan(a) } });
    try {
      await this.kopplaDokumentmapp(r.id);
    } catch (e) {
      console.warn(`Kunde inte skapa dokumentmapp för ansökan ${r.id}`, e);
    }
    return this.hamtaAnsokan(r.id);
  },

  // Skapar ansökans mapp i dokumentbiblioteket och sparar länken i kolumnen Dokument
  async kopplaDokumentmapp(id) {
    // Finns mappen redan (filer uppladdade) används den som den är
    let mapp;
    try {
      mapp = await graph('GET', `/drives/${await driveId()}/root:/${encodeURIComponent(id)}?$select=webUrl`);
    } catch (e) {
      if (!(e instanceof GraphFel && e.status === 404)) throw e;
      mapp = await graph('POST', `/drives/${await driveId()}/root/children`, {
        json: { name: String(id), folder: {}, '@microsoft.graph.conflictBehavior': 'fail' },
      });
    }
    await graph('PATCH', `${site()}/lists/${await listId('ansokningar')}/items/${encodeURIComponent(id)}/fields`, { json: { Dokument: mapp.webUrl } });
  },

  async uppdateraAnsokan(id, andringar) {
    await graph('PATCH', `${site()}/lists/${await listId('ansokningar')}/items/${encodeURIComponent(id)}/fields`, { json: faltFranAnsokan(andringar) });
    return this.hamtaAnsokan(id);
  },

  // Raderar ansökan helt: dokumentmappen och raden i listan (hamnar i webbplatsens papperskorg)
  async raderaAnsokan(id) {
    try {
      await graph('DELETE', `/drives/${await driveId()}/root:/${encodeURIComponent(id)}`);
    } catch (e) {
      if (!(e instanceof GraphFel && e.status === 404)) throw e;
    }
    try {
      await graph('DELETE', `${site()}/lists/${await listId('ansokningar')}/items/${encodeURIComponent(id)}`);
    } catch (e) {
      if (!(e instanceof GraphFel && e.status === 404)) throw e;
    }
  },

  // Namnen på alla mappar i dokumentbiblioteket (en per ansökan, namnet är ansökans id)
  async listaDokumentmappar() {
    let url = `/drives/${await driveId()}/root/children?$select=name,folder&$top=999`;
    const namn = [];
    while (url) {
      const svar = await graph('GET', url);
      namn.push(...svar.value.filter((f) => f.folder).map((f) => f.name));
      url = svar['@odata.nextLink'];
    }
    return namn;
  },

  async raderaDokumentmapp(namn) {
    try {
      await graph('DELETE', `/drives/${await driveId()}/root:/${encodeURIComponent(namn)}`);
    } catch (e) {
      if (!(e instanceof GraphFel && e.status === 404)) throw e;
    }
  },

  async listaDokument(ansokanId) {
    try {
      const svar = await graph('GET', `/drives/${await driveId()}/root:/${encodeURIComponent(ansokanId)}:/children?$select=id,name,size,createdDateTime&$top=200`);
      // Dokumenttypen står först i filnamnet: "betyg - fil.pdf"
      return svar.value.map((f) => ({ id: f.id, namn: f.name, storlek: f.size, skapad: f.createdDateTime, typ: f.name.split(' - ')[0] }));
    } catch (e) {
      if (e instanceof GraphFel && e.status === 404) return [];
      throw e;
    }
  },

  async laggTillDokument(ansokanId, { filnamn, typ, data, mime }) {
    const sokvag = `/drives/${await driveId()}/root:/${encodeURIComponent(ansokanId)}/${encodeURIComponent(filnamn)}`;
    const f = await laddaUpp(sokvag, data, mime);
    return { id: f.id, namn: f.name, storlek: f.size, skapad: f.createdDateTime, typ };
  },

  // ---------- Kurskatalogen ----------
  // Raderna kommer som listor i samma kolumnordning som de gamla Google-arken.
  async katalog() {
    const [k, t] = await Promise.all([allaRader('kurser'), allaRader('katalogtexter')]);
    return { kurser: k.sort(iOrdning).map((r) => tillRad(r.fields, KURS_KOLUMNER)), texter: t.sort(iOrdning).map((r) => tillRad(r.fields, TEXT_KOLUMNER)) };
  },

  // Byter ut alla rader i listan Kurser (en ny kursöversikt ersätter den gamla)
  async ersattKurser(rader) {
    const lista = await listId('kurser');
    const gamla = await allaRader('kurser');
    await batch(gamla.map((r) => ({ method: 'DELETE', url: `${site()}/lists/${lista}/items/${r.id}` })));
    await batch(rader.map((rad) => ({ method: 'POST', url: `${site()}/lists/${lista}/items`, body: { fields: tillFalt(rad, KURS_KOLUMNER) } })));
  },

  // Raderna i Kurser med id, för synken mot kursplanerna
  async kurserMedId() {
    return (await allaRader('kurser')).sort(iOrdning).map((r) => ({ id: r.id, f: tillRad(r.fields, KURS_KOLUMNER) }));
  },

  // Ändrar fält på befintliga rader och lägger till nya (raderar aldrig)
  async uppdateraKurser({ uppdatera, nya }) {
    const lista = await listId('kurser');
    await batch(uppdatera.map((u) => ({ method: 'PATCH', url: `${site()}/lists/${lista}/items/${u.id}/fields`, body: u.fields })));
    await batch(nya.map((rad) => ({ method: 'POST', url: `${site()}/lists/${lista}/items`, body: { fields: tillFalt(rad, KURS_KOLUMNER) } })));
  },

  // Den senast ändrade PDF:en i Katalogdata/Kursoversikt (utan innehåll)
  async kursoversiktInfo() {
    const mapp = await hittaFil('katalogdata', KATALOG.pdfMapp, 'id');
    if (!mapp) return null;
    const filer = (await graph('GET', `/drives/${await driveId('katalogdata')}/items/${mapp.id}/children?$select=id,name,lastModifiedDateTime,file&$top=200`)).value
      .filter((f) => f.file && /\.pdf$/i.test(f.name))
      .sort((a, b) => b.lastModifiedDateTime.localeCompare(a.lastModifiedDateTime));
    return filer.length ? { id: filer[0].id, namn: filer[0].name, andrad: filer[0].lastModifiedDateTime } : null;
  },

  async kursoversiktPdf() {
    const info = await this.kursoversiktInfo();
    if (!info) return null;
    const res = await graph('GET', `/drives/${await driveId('katalogdata')}/items/${info.id}/content`, { raw: true });
    return { namn: info.namn, andrad: info.andrad, data: Buffer.from(await res.arrayBuffer()) };
  },

  // Alla kursplaner (PDF) i Katalogdata/Kursplaner, ett lager undermappar (mappnamnet = ämne)
  async kursplaner() {
    const mapp = await hittaFil('katalogdata', KATALOG.kursplanMapp, 'id');
    if (!mapp) return [];
    const drive = await driveId('katalogdata');
    const barn = async (id) => {
      const ut = [];
      let url = `/drives/${drive}/items/${id}/children?$select=id,name,lastModifiedDateTime,file,folder&$top=999`;
      while (url) { const s = await graph('GET', url); ut.push(...s.value); url = s['@odata.nextLink']; }
      return ut;
    };
    const rot = await barn(mapp.id);
    const ut = rot.filter((f) => f.file && /\.pdf$/i.test(f.name)).map((f) => ({ id: f.id, namn: f.name, mapp: '', andrad: f.lastModifiedDateTime }));
    for (const fo of rot.filter((f) => f.folder)) {
      for (const f of await barn(fo.id)) {
        if (f.file && /\.pdf$/i.test(f.name)) ut.push({ id: f.id, namn: f.name, mapp: fo.name, andrad: f.lastModifiedDateTime });
      }
    }
    return ut.sort((a, b) => a.namn.localeCompare(b.namn, 'sv'));
  },

  // En kursplan – bara filer som ligger under Katalogdata/Kursplaner lämnas ut
  async kursplanPdf(id) {
    if (!/^[A-Z0-9]{10,64}$/i.test(id)) return null;
    let f;
    try {
      f = await graph('GET', `/drives/${await driveId('katalogdata')}/items/${id}?$select=id,name,lastModifiedDateTime,file,parentReference`);
    } catch (e) {
      if (e instanceof GraphFel && (e.status === 404 || e.status === 400)) return null;
      throw e;
    }
    const sokvag = decodeURIComponent(f.parentReference?.path || '');
    if (!f.file || !/\.pdf$/i.test(f.name) || !new RegExp(`root:/${KATALOG.kursplanMapp}(/|$)`).test(sokvag)) return null;
    const res = await graph('GET', `/drives/${await driveId('katalogdata')}/items/${f.id}/content`, { raw: true });
    return { namn: f.name, andrad: f.lastModifiedDateTime, data: Buffer.from(await res.arrayBuffer()) };
  },

  // kursoversikt.json som den schemalagda inläsningen lägger i Katalogdata
  async lasImportfil() {
    const fil = await hittaFil('katalogdata', KATALOG.importfil);
    if (!fil) return null;
    const res = await graph('GET', `/drives/${await driveId('katalogdata')}/items/${fil.id}/content`, { raw: true });
    return { id: fil.id, innehall: await res.text() };
  },

  async arkiveraImportfil(id, nyttNamn) {
    const mapp = await hittaFil('katalogdata', KATALOG.inlastaMapp, 'id');
    await graph('PATCH', `/drives/${await driveId('katalogdata')}/items/${id}`, {
      json: { name: nyttNamn, ...(mapp ? { parentReference: { id: mapp.id } } : {}), '@microsoft.graph.conflictBehavior': 'rename' },
    });
  },

  // Skapar listor, kolumner och bibliotek som saknas. Säker att köra flera gånger.
  async installera() {
    const logg = [];
    const befintliga = (await graph('GET', `${site()}/lists?$select=id,name&$top=200`)).value;
    for (const [nyckel, def] of Object.entries(LISTOR)) {
      let lista = befintliga.find((l) => l.name === def.displayName);
      if (!lista) {
        lista = await graph('POST', `${site()}/lists`, { json: { displayName: def.displayName, description: def.description, list: { template: 'genericList' } } });
        logg.push(`Skapade listan ${def.displayName}`);
      }
      const kolumner = (await graph('GET', `${site()}/lists/${lista.id}/columns?$select=name`)).value.map((c) => c.name);
      for (const kol of def.columns) {
        if (kolumner.includes(kol.name)) continue;
        await graph('POST', `${site()}/lists/${lista.id}/columns`, { json: kol });
        logg.push(`La till kolumnen ${def.displayName}.${kol.name}`);
      }
      if (def.titel) {
        const t = (await graph('GET', `${site()}/lists/${lista.id}/columns?$filter=name eq 'Title'&$select=id,displayName`)).value[0];
        if (t && t.displayName !== def.titel) {
          await graph('PATCH', `${site()}/lists/${lista.id}/columns/${t.id}`, { json: { displayName: def.titel } });
          logg.push(`Döpte om Title till ${def.titel} i ${def.displayName}`);
        }
      }
      cache.set(nyckel, lista.id);
    }
    for (const [nyckel, def] of Object.entries(BIBLIOTEK)) {
      let bibl = befintliga.find((l) => l.name === def.displayName);
      if (!bibl) {
        bibl = await graph('POST', `${site()}/lists`, { json: { displayName: def.displayName, description: def.description, list: { template: 'documentLibrary' } } });
        logg.push(`Skapade biblioteket ${def.displayName}`);
      }
      cache.set(nyckel, bibl.id);
    }
    // Mappar för kursöversikten
    for (const namn of [KATALOG.pdfMapp, KATALOG.inlastaMapp, KATALOG.kursplanMapp, KATALOG.utbudMapp]) {
      if (await hittaFil('katalogdata', namn, 'id')) continue;
      await graph('POST', `/drives/${await driveId('katalogdata')}/root/children`, { json: { name: namn, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } });
      logg.push(`Skapade mappen Katalogdata/${namn}`);
    }
    // Katalogtexterna från Google-arket, första gången.
    // (Lades de in i fel ordning av en tidigare version läggs de in på nytt.)
    const start = JSON.parse(await readFile(new URL('../../data/katalogtexter-start.json', import.meta.url), 'utf8'));
    const texter = (await allaRader('katalogtexter')).sort(iOrdning);
    const lista = await listId('katalogtexter');
    const felOrdning = texter.length === start.length && texter[0].fields.Title !== start[0][0]
      && start.every((rad) => texter.some((r) => r.fields.Title === rad[0] && r.fields.Programnamn === rad[1]));
    if (felOrdning) {
      await batch(texter.map((r) => ({ method: 'DELETE', url: `${site()}/lists/${lista}/items/${r.id}` })));
      logg.push('Tog bort katalogtexter i fel ordning');
    }
    if (!texter.length || felOrdning) {
      await batch(start.map((rad) => ({ method: 'POST', url: `${site()}/lists/${lista}/items`, body: { fields: tillFalt(rad, TEXT_KOLUMNER) } })));
      logg.push(`La in ${start.length} katalogtexter`);
    }
    // Äldre ansökningar som saknar länk till sin dokumentmapp
    for (const r of await allaRader('ansokningar')) {
      if (r.fields.Dokument) continue;
      await this.kopplaDokumentmapp(r.id);
      logg.push(`Länkade dokumentmappen för ansökan ${r.id}`);
    }
    return logg.length ? logg : ['Allt fanns redan'];
  },
};
