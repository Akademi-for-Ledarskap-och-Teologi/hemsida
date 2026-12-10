// Lagring i en SharePoint-webbplats via Microsoft Graph.
// Webbplatsen anges bara av appinställningen SP_SITE_ID. Byt den för att flytta
// verktyget till en annan webbplats (appen behöver då skrivrätt där, se instruktionen).
import { graph, laddaUpp, GraphFel } from '../graph.js';
import { config } from '../config.js';
import { LISTOR, BIBLIOTEK } from './schema.js';
import { utbudFranFalt, ansokanFranFalt, faltFranAnsokan } from './modell.js';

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

async function driveId() {
  if (cache.has('drive')) return cache.get('drive');
  const d = await graph('GET', `${site()}/lists/${await listId('dokument')}/drive?$select=id`);
  cache.set('drive', d.id);
  return d.id;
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

  async listaAnsokningar(anvandarId) {
    const rader = await allaRader('ansokningar', `fields/AnvandarId eq ${odataStrang(anvandarId)}`);
    return rader.map((r) => ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime));
  },

  async allaAnsokningar() {
    return (await allaRader('ansokningar')).map((r) => ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime));
  },

  async hamtaAnsokan(id) {
    try {
      const r = await graph('GET', `${site()}/lists/${await listId('ansokningar')}/items/${encodeURIComponent(id)}?expand=fields`);
      return ansokanFranFalt(r.id, r.fields, r.lastModifiedDateTime);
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
    // Äldre ansökningar som saknar länk till sin dokumentmapp
    for (const r of await allaRader('ansokningar')) {
      if (r.fields.Dokument) continue;
      await this.kopplaDokumentmapp(r.id);
      logg.push(`Länkade dokumentmappen för ansökan ${r.id}`);
    }
    return logg.length ? logg : ['Allt fanns redan'];
  },
};
