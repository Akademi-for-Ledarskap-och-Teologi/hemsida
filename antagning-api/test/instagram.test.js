import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SP_SITE_ID = 'x';
process.env.KEY_VAULT_URL = 'https://kv.example';
const ig = await import('../src/instagram.js');

const svar = (obj, ok = true, status = 200) => ({ ok, status, json: async () => obj, text: async () => JSON.stringify(obj) });

test('inläggen tolkas som förut och reels utanför flödet hoppas över', () => {
  const ut = ig.tolka([
    { permalink: 'p1', media_type: 'IMAGE', media_url: 'b1', caption: 'Hej', timestamp: 't1' },
    { permalink: 'p2', media_type: 'VIDEO', media_product_type: 'REELS', is_shared_to_feed: false, media_url: 'v' },
    { permalink: 'p3', media_type: 'VIDEO', media_product_type: 'REELS', thumbnail_url: 'th', media_url: 'v' },
    { permalink: 'p4', media_type: 'CAROUSEL_ALBUM', media_url: 'b4' },
  ]);
  assert.deepEqual(ut.map((p) => [p.url, p.bild, p.typ]), [['p1', 'b1', 'bild'], ['p3', 'th', 'reel'], ['p4', 'b4', 'album']]);
});

test('flödet hämtas med nyckeln från Key Vault och senaste svaret visas vid fel', async () => {
  ig.tomInstagramCache();
  ig.hemligheter.hamta = async () => 'IGabc';
  let anropad = '';
  ig.sattHamtning(async (url) => { anropad = url; return svar({ data: [{ permalink: 'p', media_type: 'IMAGE', media_url: 'b' }] }); });
  const r = await ig.hamtaInstagram({});
  assert.equal(r.status, 200);
  assert.match(anropad, /^https:\/\/graph\.instagram\.com\/me\/media\?.*access_token=IGabc/);
  assert.equal(r.jsonBody.inlagg.length, 1);
});

test('saknad nyckel ger fel, inte krasch', async () => {
  ig.tomInstagramCache();
  ig.hemligheter.hamta = async () => '';
  const r = await ig.hamtaInstagram({});
  assert.equal(r.status, 503);
  assert.ok(r.jsonBody.fel);
});

test('Instagram-nyckel förnyas och sparas i Key Vault', async () => {
  let sparad;
  ig.hemligheter.hamta = async () => 'IGgammal';
  ig.hemligheter.spara = async (n, v) => { sparad = [n, v]; };
  ig.sattHamtning(async () => svar({ access_token: 'IGny', expires_in: 5184000 }));
  assert.match(await ig.fornyaToken(), /förnyad/);
  assert.deepEqual(sparad, ['ig-token', 'IGny']);
});

test('Facebook-nyckel som snart går ut ger mejl', async () => {
  let mejl = '';
  ig.sattVarning(async (t) => { mejl = t; });
  ig.hemligheter.hamta = async (n) => (n === 'ig-token' ? 'EAAx' : '');
  ig.sattHamtning(async () => svar({ data: { is_valid: true, expires_at: Math.floor(Date.now() / 1000) + 5 * 86400 } }));
  assert.match(await ig.fornyaToken(), /mejl/);
  assert.match(mejl, /går ut om 5 dagar/);
});
