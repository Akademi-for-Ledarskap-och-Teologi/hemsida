// Instagramflödet på startsidan: de senaste inläggen från @altutbildning.
// Ersätter Apps Script-projektet "ALT Instagram (hemsidan)" (apps-script/instagram.gs).
//
// Nyckeln (åtkomsttoken från Meta-appen "ALT Hemsida Flode") ligger i Key Vault
// (appinställningen KEY_VAULT_URL), hemligheten "ig-token". Den hanterade identiteten
// läser och förnyar den; den finns aldrig i koden eller i appinställningarna.
// Valfritt: hemligheterna "ig-app-id" och "ig-app-secret" gör att en Facebook-nyckel
// (EAA…) som håller på att gå ut byts automatiskt.
import { ManagedIdentityCredential } from '@azure/identity';
import { config } from './config.js';
import { graph } from './graph.js';

const ANTAL = 8;
const IG_ID = process.env.IG_ID || '17841400691626964'; // @altutbildning
const FB_API = 'https://graph.facebook.com/v24.0';
const IG_API = 'https://graph.instagram.com';
const CACHE_MS = 30 * 60 * 1000;

// ---------- Key Vault (REST, med den hanterade identiteten) ----------
let mi;
async function kvToken() {
  mi ||= new ManagedIdentityCredential({ clientId: config.miClientId });
  return (await mi.getToken('https://vault.azure.net/.default')).token;
}
const kvUrl = (namn) => `${config.keyVaultUrl.replace(/\/$/, '')}/secrets/${namn}?api-version=7.4`;

export const hemligheter = {
  async hamta(namn) {
    const res = await fetch(kvUrl(namn), { headers: { authorization: `Bearer ${await kvToken()}` } });
    if (res.status === 404) return '';
    if (!res.ok) throw new Error(`Key Vault ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return String((await res.json()).value || '').trim();
  },
  async spara(namn, varde) {
    const res = await fetch(kvUrl(namn), {
      method: 'PUT',
      headers: { authorization: `Bearer ${await kvToken()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ value: varde, contentType: 'Instagram-token' }),
    });
    if (!res.ok) throw new Error(`Key Vault ${res.status}: ${(await res.text()).slice(0, 300)}`);
  },
};

// Utbytbara i tester
let hamtaUrl = (url) => fetch(url);
export function sattHamtning(fn) { hamtaUrl = fn; }
let varnaFn = async (text) => {
  const till = process.env.IG_VARNA_TILL || config.avsandare;
  await graph('POST', `/users/${encodeURIComponent(config.avsandare)}/sendMail`, {
    json: {
      message: {
        subject: 'Hemsidans Instagramflöde behöver en ny nyckel',
        body: { contentType: 'Text', content: text },
        toRecipients: [{ emailAddress: { address: till } }],
      },
      saveToSentItems: false,
    },
  });
};
export function sattVarning(fn) { varnaFn = fn; }

// Metas "Unified login" ger nycklar av Facebook-typ (EAA…), äldre flöden Instagram-nycklar (IG…).
const arIg = (token) => /^IG/.test(token);
function mediaUrl(token) {
  const f = `fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,is_shared_to_feed&limit=${ANTAL * 3}`;
  return `${arIg(token) ? `${IG_API}/me/media?` : `${FB_API}/${IG_ID}/media?`}${f}&access_token=${encodeURIComponent(token)}`;
}

export function tolka(data) {
  return (data || [])
    // Bara huvudflödet: reels som bara ligger under Reels-fliken hoppas över
    .filter((p) => !(p.media_product_type === 'REELS' && p.is_shared_to_feed === false))
    .map((p) => {
      const video = p.media_type === 'VIDEO';
      return {
        url: p.permalink,
        bild: video ? (p.thumbnail_url || p.media_url) : p.media_url,
        typ: p.media_product_type === 'REELS' ? 'reel' : p.media_type === 'CAROUSEL_ALBUM' ? 'album' : video ? 'video' : 'bild',
        text: (p.caption || '').slice(0, 200),
        tid: p.timestamp,
      };
    })
    .filter((p) => p.bild && p.url)
    .slice(0, ANTAL);
}

let cache = null;   // { tid, ut }
let senast = null;  // senaste lyckade svaret, visas hellre än inget
export function tomInstagramCache() { cache = null; senast = null; }

const svar = (ut, status = 200) => ({
  status,
  jsonBody: ut,
  headers: { 'cache-control': status === 200 ? 'public, max-age=900' : 'no-store' },
});

export async function hamtaInstagram(req, context) {
  if (cache && Date.now() - cache.tid < CACHE_MS) return svar(cache.ut);
  try {
    const token = await hemligheter.hamta('ig-token');
    if (!token) return svar(senast || { fel: 'Instagram-nyckeln saknas' }, senast ? 200 : 503);
    const res = await hamtaUrl(mediaUrl(token));
    if (!res.ok) {
      context?.warn?.(`Instagram svarade ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return svar(senast || { fel: `Instagram svarade ${res.status}` }, senast ? 200 : 502);
    }
    const ut = { konto: 'altutbildning', uppdaterad: new Date().toISOString(), inlagg: tolka((await res.json()).data) };
    cache = { tid: Date.now(), ut };
    senast = ut;
    return svar(ut);
  } catch (e) {
    context?.error?.(e);
    return svar(senast || { fel: 'Kunde inte hämta Instagram just nu.' }, senast ? 200 : 502);
  }
}

/** Håller nyckeln vid liv (veckovis timer).
 *  Instagram-nyckel (IG…): förnyas 60 dagar framåt.
 *  Facebook-nyckel (EAA…): kontrolleras; byts om ig-app-id/ig-app-secret finns, annars mejl 10 dagar innan. */
export async function fornyaToken(context) {
  const token = await hemligheter.hamta('ig-token');
  if (!token) { await varnaFn('Instagram-nyckeln för hemsidan saknas i Key Vault (hemligheten ig-token).'); return 'Nyckel saknas'; }

  if (arIg(token)) {
    const r = await hamtaUrl(`${IG_API}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(token)}`);
    if (!r.ok) throw new Error(`Kunde inte förnya: ${(await r.text()).slice(0, 300)}`);
    const d = await r.json();
    await hemligheter.spara('ig-token', d.access_token);
    return `Instagram-nyckel förnyad, gäller ${Math.round(d.expires_in / 86400)} dagar`;
  }

  const info = await hamtaUrl(`${FB_API}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(token)}`);
  const data = ((await info.json()) || {}).data || {};
  if (data.is_valid === false) {
    await varnaFn('Instagram-nyckeln för hemsidan är ogiltig. Skapa en ny i Meta (appen ALT Hemsida Flode) och lägg in den som hemligheten ig-token i Key Vault.');
    return 'Nyckeln är ogiltig, mejl skickat';
  }
  const slut = data.expires_at || 0;
  if (!slut) return 'Nyckeln går inte ut';
  const dagar = Math.round((slut * 1000 - Date.now()) / 86400000);
  if (dagar > 10) return `Nyckeln går ut om ${dagar} dagar`;

  const [appId, secret] = await Promise.all([hemligheter.hamta('ig-app-id'), hemligheter.hamta('ig-app-secret')]);
  if (appId && secret) {
    const x = await hamtaUrl(`${FB_API}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(secret)}&fb_exchange_token=${encodeURIComponent(token)}`);
    if (x.ok) { await hemligheter.spara('ig-token', (await x.json()).access_token); return 'Nyckeln bytt mot en ny långlivad'; }
    context?.warn?.(`Byte misslyckades: ${(await x.text()).slice(0, 300)}`);
  }
  await varnaFn(`Instagram-nyckeln för hemsidans flöde går ut om ${dagar} dagar. Skapa en ny i Meta (appen ALT Hemsida Flode → Generate token) och lägg in den som hemligheten ig-token i Key Vault.`);
  return `Nyckeln går ut om ${dagar} dagar, mejl skickat`;
}

export async function fornyaHttp(req, context) {
  try { return { status: 200, jsonBody: { resultat: await fornyaToken(context) } }; }
  catch (e) { context.error(e); return { status: 500, jsonBody: { fel: e.message } }; }
}
