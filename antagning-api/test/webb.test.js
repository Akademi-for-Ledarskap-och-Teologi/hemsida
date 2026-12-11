import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.SP_SITE_ID = 'x';
const { webb } = await import('../src/webb/lagring.js');
const h = await import('../src/webb/handlers.js');

const req = (params = {}, query = '') => ({ url: 'https://api.example/api/webb/x' + query, params, query: new URLSearchParams(query) });

test('personalbilder byts mot adresser till nedskalade bilder', async () => {
  h.tomWebbCache();
  Object.assign(webb, {
    rader: async () => [['Namn', 'E-post', 'Lärare', 'Profilsida', 'Bild'], ['Anna Ek', 'a@x.se', 'Lärare', '', ''], ['Bo', '', '', '', 'saknas.jpg'], ['Cia', '', '', '', 'https://bild/1.jpg']],
    filer: async () => [{ id: 'ID1', namn: 'Anna Ek VT26.jpg' }],
  });
  const r = await h.hamtaLista(req({ lista: 'personal' }));
  assert.equal(r.status, 200);
  assert.equal(r.jsonBody.rader[1][4], 'https://api.example/api/webb/fil/ID1?w=700');
  assert.equal(r.jsonBody.rader[2][4], '');
  assert.equal(r.jsonBody.rader[3][4], 'https://bild/1.jpg');
});

test('gradientbilder hittas utan filändelse', async () => {
  h.tomWebbCache();
  Object.assign(webb, {
    rader: async () => [['Block', 'Ruta', 'Bild'], ['startsida', 'Om oss', 'ALT Dagarna HT2648 - stor']],
    filer: async () => [{ id: 'G1', namn: 'ALT Dagarna HT2648 - stor.jpeg' }],
  });
  const r = await h.hamtaLista(req({ lista: 'gradientbilder' }));
  assert.equal(r.jsonBody.rader[1][2], 'https://api.example/api/webb/fil/G1?w=2000');
});

test('okänd lista ger 404', async () => {
  assert.equal((await h.hamtaLista(req({ lista: 'ansokningar' }))).status, 404);
});

test('IPS-katalogen: listans uppgifter går före filnamnet', () => {
  const filer = [
    { id: 'A', namn: '12_ips_forapporter_bonusforsamlingen_ebook_20240502.pdf', mapp: 'IPS-Rapporter' },
    { id: 'B', namn: '03-vart-behov-av-sanning.pdf', mapp: 'Skrifter' },
    { id: 'C', namn: 'lös.pdf', mapp: '' },
  ];
  const rader = [['Titel', 'Fil'], ['Bonusförsamlingen', '12_ips_forapporter_bonusforsamlingen_ebook_20240502.pdf', 'IPS-Rapporter', '12', 'Under', 'Anna Ek', '2024', '978-1', '', '', 'Nej', '']];
  const k = h.byggIps(filer, rader, 'https://api');
  assert.deepEqual(k.series.map((s) => s.name), ['IPS-Rapporter', 'Skrifter']);
  const a = k.series[0].items[0];
  assert.equal(a.title, 'Bonusförsamlingen'); assert.equal(a.nr, 12); assert.equal(a.year, 2024); assert.equal(a.authors, 'Anna Ek');
  assert.equal(a.pdf, 'https://api/webb/fil/A'); assert.equal(a.dl, 'https://api/webb/fil/A?ladda=1');
  const b = k.series[1].items[0];
  assert.equal(b.nr, 3); assert.equal(b.title, 'Vart behov av sanning');
});

test('filer i samma form som förut', async () => {
  h.tomWebbCache();
  Object.assign(webb, { filer: async () => [{ id: 'U1', namn: 'x.pdf', mime: 'application/pdf', rubrik: 'Vem blir frälst?', mapp: '' }] });
  const r = await h.hamtaFiler(req({ mapp: 'uppsatser' }));
  assert.deepEqual(r.jsonBody.files[0], { id: 'sp:U1', name: 'x.pdf', mimeType: 'application/pdf', description: 'Vem blir frälst?', mapp: '', url: 'https://api.example/api/webb/fil/U1' });
});

test('fil: bredden rundas upp och nedladdning ger attachment', async () => {
  let fick;
  Object.assign(webb, { fil: async (id, b) => { fick = [id, b]; return { namn: 'å.pdf', mime: 'application/pdf', data: Buffer.from('x') }; } });
  const r = await h.hamtaFil(req({ id: 'sp:ABCDEFGHIJ' }, '?w=650&ladda=1'));
  assert.deepEqual(fick, ['ABCDEFGHIJ', 700]);
  assert.match(r.headers['content-disposition'], /^attachment/);
});

test('utbildningstexter: bildnamn byts mot adress, fullständiga länkar lämnas', async () => {
  h.tomWebbCache();
  const bild = 'Bild (filnamn i mappen Gradientbilder, eller bildlänk)';
  Object.assign(webb, {
    rader: async () => [['Program-ID (ändra inte)', 'Ordning', 'Synlig (Ja/Nej)', 'Rubrik', 'Fråga på kortet', 'Beskrivning', 'Faktarad', 'Färg (hex)', 'Textfärg (Ljus/Mörk)', bild],
      ['TA', '1', 'Ja', 'Teologiåret', '', '', '', '#2f575f', 'Ljus', 'ALT Dagarna HT2639 - stor'], ['PP', '2', 'Ja', 'Pastorsprogrammet', '', '', '', '#c07a63', 'Ljus', 'https://bild/1.jpg']],
    filer: async () => [{ id: 'G9', namn: 'ALT Dagarna HT2639 - stor.jpeg' }],
  });
  const r = await h.hamtaLista(req({ lista: 'utbildning' }));
  assert.equal(r.status, 200);
  assert.equal(r.jsonBody.rader[1][9], 'https://api.example/api/webb/fil/G9?w=1200');
  assert.equal(r.jsonBody.rader[2][9], 'https://bild/1.jpg');
});
