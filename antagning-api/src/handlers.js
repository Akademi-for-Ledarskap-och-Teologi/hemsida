// Logiken bakom varje anrop. index.js kopplar dem till Azure Functions.
import { sokande, EjInloggad } from './auth.js';
import { lagring } from './lagring/index.js';
import { arOppet } from './lagring/modell.js';
import { LASTA, MEJLSTATUSAR } from './lagring/schema.js';
import * as v from './validering.js';
import { skicka } from './mejl.js';
import { config } from './config.js';

const UTBILDNINGAR = ['teologi', 'pastor', 'diakoni', 'mission', 'master', 'fristaende'];
const svar = (status, jsonBody) => ({ status, jsonBody, headers: { 'cache-control': 'no-store' } });
const fel = (status, meddelande, falt) => svar(status, { fel: meddelande, ...(falt ? { falt } : {}) });

// ---------- Enkel spärr mot för många anrop (per sökande och instans) ----------
const anrop = new Map();
export function spärr(nyckel, max, sekunder) {
  const nu = Date.now();
  const lista = (anrop.get(nyckel) || []).filter((t) => nu - t < sekunder * 1000);
  lista.push(nu);
  anrop.set(nyckel, lista);
  if (anrop.size > 5000) anrop.clear();
  return lista.length > max;
}

function skyddad(fn) {
  return async (request, context) => {
    try {
      const anv = await sokande(request);
      if (request.method !== 'GET' && spärr(`w:${anv.id}`, 60, 600)) return fel(429, 'För många ändringar på kort tid. Vänta en stund och försök igen.');
      return await fn(request, context, anv);
    } catch (e) {
      if (e instanceof EjInloggad) return fel(401, 'Du behöver logga in igen.');
      if (e instanceof v.Ogiltigt) return fel(400, e.message, e.falt);
      context?.error?.(e);
      return fel(500, 'Något gick fel hos oss. Försök igen om en stund eller mejla antagning@altutbildning.se.');
    }
  };
}

// Det sökanden får se om sin ansökan (inte interna fält)
function publik(a, dokument) {
  return {
    id: a.id, status: a.status, utbildning: a.utbildning, termin: a.termin, valIds: a.valIds, val: a.val,
    fornamn: a.fornamn, efternamn: a.efternamn, epost: a.epost, personnummer: a.personnummer, telefon: a.telefon,
    adress: a.adress, postnummer: a.postnummer, postort: a.postort, studieort: a.studieort, studietakt: a.studietakt,
    ovrigt: a.ovrigt, inskickad: a.inskickad, andrad: a.andrad,
    meddelande: a.status === 'Komplettering begärs' || LASTA.includes(a.status) ? a.meddelande : '',
    kanAndras: kanAndras(a), kanLaddaUpp: !LASTA.includes(a.status),
    ...(dokument ? { dokument } : {}),
  };
}
const kanAndras = (a) => a.status === 'Utkast' || a.status === 'Komplettering begärs';

async function egenAnsokan(id, anv) {
  if (!/^\d{1,12}$/.test(String(id))) return null;
  const a = await lagring().hamtaAnsokan(String(id));
  return a && a.anvandarId === anv.id ? a : null;
}

// ---------- Utbud ----------
let utbudCache = { tid: 0, data: null };
async function oppetUtbud() {
  if (!utbudCache.data || Date.now() - utbudCache.tid > 5 * 60 * 1000) {
    utbudCache = { tid: Date.now(), data: await lagring().listaUtbud() };
  }
  return utbudCache.data.filter((u) => arOppet(u));
}
export function tomUtbudCache() { utbudCache = { tid: 0, data: null }; katalogCache = { tid: 0, data: null }; kursplanCache = { tid: 0, data: null }; }

// ---------- Kurskatalogen (öppen för alla, inga personuppgifter) ----------
let katalogCache = { tid: 0, data: null };
export async function hamtaKatalog(request, context) {
  try {
    if (!katalogCache.data || Date.now() - katalogCache.tid > 5 * 60 * 1000) {
      const [{ kurser, texter }, pdf] = await Promise.all([lagring().katalog(), lagring().kursoversiktInfo()]);
      katalogCache = { tid: Date.now(), data: { kurser, texter, kursoversikt: pdf && { namn: pdf.namn, andrad: pdf.andrad } } };
    }
    // Det som går att söka just nu, så att katalogen kan visa "Sökbar nu"
    const sokbart = (await oppetUtbud()).map(({ kurskod, utbildning, termin, studieort, namn, stanger }) => ({ kurskod, utbildning, termin, studieort, namn, stanger }));
    return { status: 200, jsonBody: { ...katalogCache.data, sokbart }, headers: { 'cache-control': 'public, max-age=300' } };
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta kurskatalogen just nu.');
  }
}

export async function hamtaKursoversikt(request, context) {
  try {
    const pdf = await lagring().kursoversiktPdf();
    if (!pdf) return fel(404, 'Ingen kursöversikt är uppladdad.');
    return pdfSvar(pdf);
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta kursöversikten just nu.');
  }
}

// ---------- Kursplaner (öppna PDF:er) ----------
// Listan har samma form som Drive-API:ts files-svar, så att blocken kan byta källa utan att ändra sin tolkning.
let kursplanCache = { tid: 0, data: null };
export async function hamtaKursplaner(request, context) {
  try {
    if (!kursplanCache.data || Date.now() - kursplanCache.tid > 5 * 60 * 1000) {
      const filer = (await lagring().kursplaner()).map((f) => ({ id: `sp:${f.id}`, name: f.namn, mimeType: 'application/pdf', mapp: f.mapp, andrad: f.andrad }));
      kursplanCache = { tid: Date.now(), data: { files: filer } };
    }
    return { status: 200, jsonBody: kursplanCache.data, headers: { 'cache-control': 'public, max-age=300' } };
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta kursplanerna just nu.');
  }
}

export async function hamtaKursplan(request, context) {
  try {
    const id = String(request.params?.id || '').replace(/^sp:/, '').replace(/\.pdf$/i, '');
    const pdf = await lagring().kursplanPdf(id);
    if (!pdf) return fel(404, 'Kursplanen finns inte.');
    return pdfSvar(pdf);
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta kursplanen just nu.');
  }
}

// Engångsflytt (drift): kopierar kursplanerna från en Drive-mapp som går att läsa med en API-nyckel.
// Filer som redan finns i SharePoint med samma namn och mapp hoppas över.
export async function kopieraKursplanerHttp(request, context) {
  try {
    const { driveMapp, nyckel } = await request.json();
    if (!/^[\w-]{10,80}$/.test(driveMapp || '') || !/^[\w-]{20,60}$/.test(nyckel || '')) return fel(400, 'driveMapp och nyckel krävs.');
    const lista = async (mapp) => {
      const ut = []; let sida = '';
      do {
        const q = encodeURIComponent(`'${mapp}' in parents and trashed=false`);
        const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&key=${nyckel}&pageSize=1000&fields=nextPageToken,files(id,name,mimeType)${sida ? `&pageToken=${sida}` : ''}`);
        if (!r.ok) throw new Error(`Drive svarade ${r.status}`);
        const d = await r.json(); ut.push(...(d.files || [])); sida = d.nextPageToken || '';
      } while (sida);
      return ut;
    };
    const rot = await lista(driveMapp);
    const filer = rot.filter((f) => /\.pdf$/i.test(f.name)).map((f) => ({ ...f, mapp: '' }));
    for (const fo of rot.filter((f) => f.mimeType === 'application/vnd.google-apps.folder')) {
      for (const f of await lista(fo.id)) if (/\.pdf$/i.test(f.name)) filer.push({ ...f, mapp: fo.name.normalize('NFC') });
    }
    const finns = new Set((await lagring().kursplaner()).map((f) => `${f.mapp}/${f.namn.normalize('NFC')}`));
    let kopierade = 0, fanns = 0; const fel_ = [];
    for (const f of filer) {
      const namn = f.name.normalize('NFC');
      if (finns.has(`${f.mapp}/${namn}`)) { fanns++; continue; }
      try {
        const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${nyckel}`);
        if (!r.ok) throw new Error(`Drive svarade ${r.status}`);
        await lagring().sparaKursplan(f.mapp, namn, Buffer.from(await r.arrayBuffer()));
        kopierade++;
      } catch (e) { fel_.push(`${namn}: ${e.message}`); }
    }
    kursplanCache = { tid: 0, data: null };
    return svar(200, { iDrive: filer.length, kopierade, fanns, fel: fel_ });
  } catch (e) {
    context?.error?.(e);
    return fel(500, String(e.message || e));
  }
}

function pdfSvar(pdf) {
  const namn = pdf.namn.replace(/[^\w.\- ]/g, '_');
  return {
    status: 200, body: pdf.data,
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `inline; filename="${namn}"; filename*=UTF-8''${encodeURIComponent(pdf.namn)}`,
      'cache-control': 'public, max-age=3600',
      'last-modified': new Date(pdf.andrad).toUTCString(),
    },
  };
}

// Läser in kursoversikt.json (från den schemalagda tolkningen av PDF:en) i listan Kurser.
// Samma spärrar som förut: för få kurser eller trasig fil skriver inget.
export async function lasInKursoversikt(context) {
  const fil = await lagring().lasImportfil();
  if (!fil) return { inlast: 0 };
  let rader;
  try {
    const d = JSON.parse(fil.innehall);
    rader = Array.isArray(d) ? d : d.rader;
    if (!Array.isArray(rader)) throw new Error('saknar rader');
  } catch (e) {
    await lagring().arkiveraImportfil(fil.id, `TRASIG-${stampel()}.json`);
    throw new Error(`kursoversikt.json gick inte att läsa: ${e.message}`);
  }
  if (/^kurskod/i.test(String(rader[0]?.[0] || ''))) rader = rader.slice(1);
  rader = rader.filter((r) => Array.isArray(r) && /[A-Z]{2}\d{2,3}/i.test(String(r[0] || ''))).map((r) => r.slice(0, 11).map((x) => String(x ?? '')));
  if (rader.length < 30) {
    await lagring().arkiveraImportfil(fil.id, `FOR-FA-KURSER-${stampel()}.json`);
    throw new Error(`kursoversikt.json har bara ${rader.length} kurser – listan Kurser lämnades orörd`);
  }
  await lagring().ersattKurser(rader);
  await lagring().arkiveraImportfil(fil.id, `kursoversikt-${stampel()}.json`);
  katalogCache = { tid: 0, data: null };
  context?.log?.(`Läste in ${rader.length} kurser från kursöversikten`);
  return { inlast: rader.length };
}
const stampel = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

export async function lasInKursoversiktHttp(request, context) {
  try {
    return svar(200, await lasInKursoversikt(context));
  } catch (e) {
    context?.error?.(e);
    return fel(500, String(e.message || e));
  }
}

export async function hamtaUtbud(request, context) {
  try {
    const u = await oppetUtbud();
    return { status: 200, jsonBody: u.map(({ publicerad, ...rest }) => rest), headers: { 'cache-control': 'public, max-age=300' } };
  } catch (e) {
    context?.error?.(e);
    return fel(500, 'Kunde inte hämta utbudet just nu.');
  }
}

// Läser in fälten sökanden får ändra. Okända fält ignoreras.
async function lasFalt(body, nuvarande) {
  const f = {};
  if ('fornamn' in body) f.fornamn = v.rensa(body.fornamn, 80);
  if ('efternamn' in body) f.efternamn = v.rensa(body.efternamn, 80);
  if ('saknarPersonnummer' in body || 'personnummer' in body) {
    const p = body.personnummer ?? nuvarande?.personnummer ?? '';
    if (p === '') f.personnummer = '';
    else f.personnummer = body.saknarPersonnummer ? `${v.fodelsedatum(p)} (saknar svenskt personnummer)` : v.personnummer(p);
  }
  if ('telefon' in body) f.telefon = v.telefon(body.telefon);
  if ('adress' in body) f.adress = v.rensa(body.adress, 120);
  if ('postnummer' in body) f.postnummer = v.postnummer(body.postnummer);
  if ('postort' in body) f.postort = v.rensa(body.postort, 80);
  if ('studieort' in body) f.studieort = v.rensa(body.studieort, 80);
  if ('studietakt' in body) f.studietakt = v.rensa(body.studietakt, 40);
  if ('ovrigt' in body) f.ovrigt = v.rensa(body.ovrigt, 4000);
  if ('utbildning' in body) {
    if (!UTBILDNINGAR.includes(body.utbildning)) throw new v.Ogiltigt('Välj en utbildning.', 'utbildning');
    f.utbildning = body.utbildning;
  }
  if ('valIds' in body) {
    if (!Array.isArray(body.valIds) || body.valIds.length > 30) throw new v.Ogiltigt('Ogiltigt val av kurser.', 'valIds');
    const ids = [...new Set(body.valIds.map(String))];
    const utbud = await oppetUtbud();
    const valda = ids.map((id) => utbud.find((u) => u.id === id));
    if (valda.some((u) => !u)) throw new v.Ogiltigt('Någon av kurserna går inte längre att söka. Välj igen.', 'valIds');
    const terminer = [...new Set(valda.map((u) => u.termin))];
    if (terminer.length > 1) throw new v.Ogiltigt('Sök kurser för en termin i taget.', 'valIds');
    f.valIds = ids;
    f.termin = terminer[0] || '';
    f.val = valda.map((u) => [u.kurskod, u.namn].filter(Boolean).join(' – ') + (u.studieort ? ` (${u.studieort})` : '')).join('\n');
  }
  return f;
}

export const minaAnsokningar = skyddad(async (request, context, anv) => {
  const lista = await lagring().listaAnsokningar(anv.id);
  const med = await Promise.all(lista.map(async (a) => publik(a, await lagring().listaDokument(a.id))));
  med.sort((a, b) => Number(b.id) - Number(a.id));
  return svar(200, { anvandare: { epost: anv.epost, fornamn: anv.fornamn, efternamn: anv.efternamn }, ansokningar: med });
});

export const skapaAnsokan = skyddad(async (request, context, anv) => {
  if (!anv.epost) return fel(400, 'Inloggningen saknar e-postadress. Logga ut och in igen.');
  const befintliga = await lagring().listaAnsokningar(anv.id);
  if (befintliga.filter((a) => a.status === 'Utkast').length >= 3) return fel(409, 'Du har redan tre påbörjade ansökningar. Fortsätt med någon av dem.');
  const body = await request.json().catch(() => ({}));
  const f = await lasFalt({ fornamn: anv.fornamn, efternamn: anv.efternamn, ...body });
  const a = await lagring().skapaAnsokan({ ...f, anvandarId: anv.id, epost: anv.epost, status: 'Utkast', mejladStatus: '' });
  return svar(201, publik(a, []));
});

export const uppdateraAnsokan = skyddad(async (request, context, anv) => {
  const a = await egenAnsokan(request.params.id, anv);
  if (!a) return fel(404, 'Ansökan finns inte.');
  if (!kanAndras(a)) return fel(409, 'Ansökan är inskickad och kan inte ändras. Mejla antagning@altutbildning.se om något behöver rättas.');
  const body = await request.json().catch(() => ({}));
  const ny = await lagring().uppdateraAnsokan(a.id, await lasFalt(body, a));
  return svar(200, publik(ny, await lagring().listaDokument(a.id)));
});

export const skickaIn = skyddad(async (request, context, anv) => {
  const a = await egenAnsokan(request.params.id, anv);
  if (!a) return fel(404, 'Ansökan finns inte.');
  if (!kanAndras(a)) return fel(409, 'Ansökan är redan inskickad.');
  const saknas = [['fornamn', 'förnamn'], ['efternamn', 'efternamn'], ['personnummer', 'personnummer'], ['telefon', 'telefonnummer'], ['adress', 'adress'], ['postnummer', 'postnummer'], ['postort', 'postort'], ['utbildning', 'utbildning']]
    .filter(([k]) => !a[k]).map(([, t]) => t);
  if (!a.valIds.length) saknas.push('minst en kurs eller ett program');
  if (saknas.length) return fel(400, `Fyll i ${saknas.join(', ')} innan du skickar in.`);
  // Kurserna måste fortfarande gå att söka när ansökan skickas in (utom vid komplettering)
  if (a.status === 'Utkast') {
    const oppna = new Set((await oppetUtbud()).map((u) => u.id));
    if (a.valIds.some((id) => !oppna.has(id))) return fel(409, 'Ansökan har stängt för någon av kurserna du valt. Ta bort den eller kontakta antagningen.');
  }
  const forsta = a.status === 'Utkast';
  const ny = await lagring().uppdateraAnsokan(a.id, { status: 'Inskickad', inskickad: forsta ? new Date().toISOString() : a.inskickad, mejladStatus: '' });
  if (forsta) {
    try { await skicka('mottagen', ny); } catch (e) { context?.warn?.('Kvittensmejl gick inte iväg', e); }
  }
  return svar(200, publik(ny, await lagring().listaDokument(a.id)));
});

export const aterta = skyddad(async (request, context, anv) => {
  const a = await egenAnsokan(request.params.id, anv);
  if (!a) return fel(404, 'Ansökan finns inte.');
  if (LASTA.includes(a.status)) return fel(409, 'Ansökan är redan färdigbehandlad.');
  const ny = await lagring().uppdateraAnsokan(a.id, { status: 'Återtagen' });
  return svar(200, publik(ny, await lagring().listaDokument(a.id)));
});

export const DOKUMENTTYPER = ['betyg', 'hogskola', 'funktion', 'cv', 'brev', 'personbevis', 'bibelskola', 'kandidat', 'ovrigt'];

export const laddaUppDokument = skyddad(async (request, context, anv) => {
  if (spärr(`u:${anv.id}`, 30, 3600)) return fel(429, 'Du har laddat upp många filer på kort tid. Vänta en stund.');
  const a = await egenAnsokan(request.params.id, anv);
  if (!a) return fel(404, 'Ansökan finns inte.');
  if (LASTA.includes(a.status)) return fel(409, 'Ansökan är färdigbehandlad. Mejla antagning@altutbildning.se om du behöver skicka något.');
  const typ = String(request.query.get('typ') || 'ovrigt');
  if (!DOKUMENTTYPER.includes(typ)) return fel(400, 'Okänd dokumenttyp.');
  const langd = Number(request.headers.get('content-length') || 0);
  if (langd > config.maxFilstorlek) return fel(413, 'Filen är större än 10 MB.');
  const data = Buffer.from(await request.arrayBuffer());
  if (!data.length) return fel(400, 'Filen är tom.');
  if (data.length > config.maxFilstorlek) return fel(413, 'Filen är större än 10 MB.');
  const t = v.filtyp(data);
  if (!t) return fel(415, 'Bara PDF, JPG och PNG går att ladda upp.');
  const befintliga = await lagring().listaDokument(a.id);
  if (befintliga.length >= config.maxFilerPerAnsokan) return fel(409, 'Ansökan har redan 20 filer. Slå ihop dokument till en PDF eller mejla antagningen.');
  const namn = v.filnamn(request.query.get('filnamn') || 'dokument', t.ext);
  const d = await lagring().laggTillDokument(a.id, { filnamn: `${typ} - ${namn}`, typ, data, mime: t.mime });
  return svar(201, d);
});

// ---------- Personalens sida: mejl när status ändras i SharePoint ----------
export async function skickaBesked(context) {
  const alla = await lagring().allaAnsokningar();
  const attSkicka = alla.filter((a) => MEJLSTATUSAR.includes(a.status) && a.mejladStatus !== a.status && a.epost);
  let skickade = 0;
  for (const a of attSkicka) {
    try {
      await skicka(a.status, a);
      await lagring().uppdateraAnsokan(a.id, { mejladStatus: a.status, svarSkickatDatum: new Date().toISOString() });
      skickade++;
    } catch (e) {
      context?.error?.(`Besked till ansökan ${a.id} gick inte iväg`, e);
    }
  }
  return skickade;
}

export async function installera(request, context) {
  try {
    return svar(200, { klart: await lagring().installera() });
  } catch (e) {
    context?.error?.(e);
    return fel(500, String(e.message || e));
  }
}
