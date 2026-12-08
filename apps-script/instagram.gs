/**
 * ALT – Instagramflöde för startsidan (altutbildning.se)
 * ------------------------------------------------------
 * Ligger som ett Apps Script-projekt på simon.vaderklint@altutbildning.se.
 * Hämtar de senaste inläggen från @altutbildning via Instagrams officiella API
 * (Instagram API with Instagram Login) och lämnar ut dem som JSON till kodblocket
 * block/startsida.html (CONFIG.instagramUrl).
 *
 * Inställning en gång:
 *   1. Projektinställningar → Skriptegenskaper → lägg till IG_TOKEN = åtkomsttoken från Meta
 *      (appen "ALT Hemsida Flode" → Instagram API → Generate access tokens).
 *   2. Kör funktionen installera() en gång (godkänn behörigheterna).
 *      Den lägger en veckovis trigger som håller nyckeln vid liv och mejlar dig om den
 *      behöver bytas.
 *   3. Distribuera → Ny distribution → Webbapp: Kör som "Jag", Åtkomst "Alla".
 *      Klistra in webbappens URL i CONFIG.instagramUrl i block/startsida.html.
 *
 * Token ligger bara här i skriptegenskaperna, aldrig i koden på hemsidan.
 */

var ANTAL = 8;                                   // hur många inlägg som hämtas
var IG_ID = '17841400691626964';                 // @altutbildning (visas i Meta vid kontot)
var FB_API = 'https://graph.facebook.com/v24.0';
var IG_API = 'https://graph.instagram.com';

/* Metas nya "Unified login" ger nycklar av Facebook-typ (EAA…), äldre flöden Instagram-nycklar (IG…).
   Skriptet klarar båda: rätt adress väljs efter nyckelns typ. */
function arIg_(token) { return /^IG/.test(token); }
function mediaUrl_(token) {
  var f = 'fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,is_shared_to_feed&limit=' + (ANTAL * 3);
  return (arIg_(token) ? IG_API + '/me/media?' : FB_API + '/' + IG_ID + '/media?') + f + '&access_token=' + encodeURIComponent(token);
}
var CACHE_SEK = 30 * 60;                         // svaret sparas en halvtimme

function doGet() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('ig');
  if (hit) return json_(hit);

  var props = PropertiesService.getScriptProperties();
  var token = (props.getProperty('IG_TOKEN') || '').trim();
  if (!token) return json_(JSON.stringify({ fel: 'IG_TOKEN saknas i skriptegenskaperna' }));

  var res = UrlFetchApp.fetch(mediaUrl_(token), { muteHttpExceptions: true });

  if (res.getResponseCode() !== 200) {
    console.warn('Instagram svarade ' + res.getResponseCode() + ': ' + res.getContentText());
    var senast = props.getProperty('IG_SENAST');           // visa senaste lyckade svaret hellre än inget
    return json_(senast || JSON.stringify({ fel: 'Instagram svarade ' + res.getResponseCode() }));
  }

  /* Bara huvudflödet: reels som bara ligger under Reels-fliken (inte delade till flödet) hoppas över */
  var data = (JSON.parse(res.getContentText()).data || []).filter(function (p) {
    return !(p.media_product_type === 'REELS' && p.is_shared_to_feed === false);
  });
  var inlagg = data.map(function (p) {
    var video = p.media_type === 'VIDEO';
    return {
      url: p.permalink,
      bild: video ? (p.thumbnail_url || p.media_url) : p.media_url,
      typ: p.media_product_type === 'REELS' ? 'reel' : (p.media_type === 'CAROUSEL_ALBUM' ? 'album' : (video ? 'video' : 'bild')),
      text: (p.caption || '').slice(0, 200),
      tid: p.timestamp
    };
  }).filter(function (p) { return p.bild && p.url; }).slice(0, ANTAL);

  var ut = JSON.stringify({ konto: 'altutbildning', uppdaterad: new Date().toISOString(), inlagg: inlagg });
  cache.put('ig', ut, CACHE_SEK);
  try { props.setProperty('IG_SENAST', ut); } catch (e) {}
  return json_(ut);
}

/** Håller nyckeln vid liv. Körs veckovis av triggern från installera().
 *  Instagram-nyckel (IG…): förnyas 60 dagar framåt.
 *  Facebook-nyckel (EAA…): kontrollerar giltigheten. Nycklar som aldrig går ut behöver inget.
 *  Går den ut: byts automatiskt om skriptegenskaperna APP_ID och APP_SECRET finns,
 *  annars skickas ett mejl till dig 10 dagar innan. */
function fornyaToken() {
  var props = PropertiesService.getScriptProperties();
  var token = (props.getProperty('IG_TOKEN') || '').trim();
  if (!token) throw new Error('IG_TOKEN saknas');

  if (arIg_(token)) {
    var r = UrlFetchApp.fetch(IG_API + '/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('Kunde inte förnya: ' + r.getContentText());
    var d = JSON.parse(r.getContentText());
    props.setProperty('IG_TOKEN', d.access_token);
    props.setProperty('IG_STATUS', 'Förnyad ' + new Date().toISOString() + ', gäller ' + Math.round(d.expires_in / 86400) + ' dagar');
    console.log('Instagram-nyckel förnyad, gäller ' + Math.round(d.expires_in / 86400) + ' dagar');
    return;
  }

  var info = UrlFetchApp.fetch(FB_API + '/debug_token?input_token=' + encodeURIComponent(token) + '&access_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
  var data = (JSON.parse(info.getContentText()).data) || {};
  if (data.is_valid === false) { varna_('Instagram-nyckeln för hemsidan är ogiltig. Skapa en ny i Meta (ALT Hemsida Flode) och klistra in den som IG_TOKEN.'); return; }
  var exp = data.data_access_expires_at || 0, ut = data.expires_at || 0;
  var slut = ut || 0, dagar = slut ? Math.round((slut * 1000 - Date.now()) / 86400000) : null;
  props.setProperty('IG_STATUS', 'Kontrollerad ' + new Date().toISOString() + (slut ? ', går ut om ' + dagar + ' dagar' : ', går inte ut') + (exp ? ', dataåtkomst till ' + new Date(exp * 1000).toISOString().slice(0, 10) : ''));
  console.log(props.getProperty('IG_STATUS'));
  if (!slut || dagar > 10) return;

  var appId = props.getProperty('APP_ID'), secret = props.getProperty('APP_SECRET');
  if (appId && secret) {
    var x = UrlFetchApp.fetch(FB_API + '/oauth/access_token?grant_type=fb_exchange_token&client_id=' + appId + '&client_secret=' + encodeURIComponent(secret) + '&fb_exchange_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (x.getResponseCode() === 200) { props.setProperty('IG_TOKEN', JSON.parse(x.getContentText()).access_token); console.log('Nyckeln bytt mot en ny långlivad'); return; }
    console.warn('Byte misslyckades: ' + x.getContentText());
  }
  varna_('Instagram-nyckeln för hemsidans flöde går ut om ' + dagar + ' dagar. Skapa en ny i Meta (appen ALT Hemsida Flode → Generate token) och klistra in den som IG_TOKEN i Apps Script-projektet "ALT Instagram (hemsidan)".');
}

function varna_(text) {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Hemsidans Instagramflöde behöver en ny nyckel', text);
  console.warn(text);
}

/** Kör en gång: förnyar token och lägger en veckovis trigger. */
function installera() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'fornyaToken') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('fornyaToken').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(6).create();
  try { fornyaToken(); } catch (e) { console.warn(e.message + ' (en ny Instagram-nyckel kan förnyas först efter 24 timmar – triggern tar det sedan)'); }
  testa();
}

/** Visar vad hemsidan får, i körloggen. */
function testa() {
  CacheService.getScriptCache().remove('ig');
  console.log(doGet().getContent());
}

function json_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON);
}
