/**
 * ALT – Instagramflöde för startsidan (altutbildning.se)
 * ------------------------------------------------------
 * Ligger som ett Apps Script-projekt på simon.vaderklint@altutbildning.se.
 * Hämtar de senaste inläggen från @altutbildning via Instagrams officiella API
 * (Instagram API with Instagram Login) och lämnar ut dem som JSON till kodblocket
 * block/startsida.html (CONFIG.instagramUrl).
 *
 * Inställning en gång:
 *   1. Projektinställningar → Skriptegenskaper → lägg till IG_TOKEN = åtkomsttoken från Meta.
 *   2. Kör funktionen installera() en gång (godkänn behörigheterna).
 *      Den förnyar token direkt och lägger en veckovis trigger som förnyar den automatiskt
 *      (token gäller 60 dagar och förlängs med 60 nya dagar vid varje förnyelse).
 *   3. Distribuera → Ny distribution → Webbapp: Kör som "Jag", Åtkomst "Alla".
 *      Klistra in webbappens URL i CONFIG.instagramUrl i block/startsida.html.
 *
 * Token ligger bara här i skriptegenskaperna, aldrig i koden på hemsidan.
 */

var ANTAL = 8;                                   // hur många inlägg som hämtas
var API = 'https://graph.instagram.com';
var CACHE_SEK = 30 * 60;                         // svaret sparas en halvtimme

function doGet() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('ig');
  if (hit) return json_(hit);

  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('IG_TOKEN');
  if (!token) return json_(JSON.stringify({ fel: 'IG_TOKEN saknas i skriptegenskaperna' }));

  var url = API + '/me/media?fields=id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp'
          + '&limit=' + ANTAL + '&access_token=' + encodeURIComponent(token);
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });

  if (res.getResponseCode() !== 200) {
    console.warn('Instagram svarade ' + res.getResponseCode() + ': ' + res.getContentText());
    var senast = props.getProperty('IG_SENAST');           // visa senaste lyckade svaret hellre än inget
    return json_(senast || JSON.stringify({ fel: 'Instagram svarade ' + res.getResponseCode() }));
  }

  var data = JSON.parse(res.getContentText()).data || [];
  var inlagg = data.map(function (p) {
    var video = p.media_type === 'VIDEO';
    return {
      url: p.permalink,
      bild: video ? (p.thumbnail_url || p.media_url) : p.media_url,
      typ: p.media_product_type === 'REELS' ? 'reel' : (p.media_type === 'CAROUSEL_ALBUM' ? 'album' : (video ? 'video' : 'bild')),
      text: (p.caption || '').slice(0, 200),
      tid: p.timestamp
    };
  }).filter(function (p) { return p.bild && p.url; });

  var ut = JSON.stringify({ konto: 'altutbildning', uppdaterad: new Date().toISOString(), inlagg: inlagg });
  cache.put('ig', ut, CACHE_SEK);
  try { props.setProperty('IG_SENAST', ut); } catch (e) {}
  return json_(ut);
}

/** Förnyar token (60 nya dagar). Körs veckovis av triggern från installera(). */
function fornyaToken() {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('IG_TOKEN');
  if (!token) throw new Error('IG_TOKEN saknas');
  var res = UrlFetchApp.fetch(API + '/refresh_access_token?grant_type=ig_refresh_token&access_token=' + encodeURIComponent(token),
                              { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('Kunde inte förnya token: ' + res.getContentText());
  var d = JSON.parse(res.getContentText());
  props.setProperty('IG_TOKEN', d.access_token);
  props.setProperty('IG_FORNYAD', new Date().toISOString() + ' (gäller ' + Math.round(d.expires_in / 86400) + ' dagar)');
  console.log('Token förnyad, gäller ' + Math.round(d.expires_in / 86400) + ' dagar till');
}

/** Kör en gång: förnyar token och lägger en veckovis trigger. */
function installera() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'fornyaToken') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('fornyaToken').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(6).create();
  try { fornyaToken(); } catch (e) { console.warn(e.message + ' (nya token kan förnyas först efter 24 timmar – triggern tar det sedan)'); }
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
