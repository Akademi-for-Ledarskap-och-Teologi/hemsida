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
export function tomUtbudCache() { utbudCache = { tid: 0, data: null }; }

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
