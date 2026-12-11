import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.LAGRING = 'minne';
process.env.CIAM_TENANT_ID = 'x';
process.env.CIAM_CLIENT_ID = 'y';

const { sattVerifierare } = await import('../src/auth.js');
const { sattLagring } = await import('../src/lagring/index.js');
const { skapaMinneslagring } = await import('../src/lagring/minne.js');
const { sattSkickare } = await import('../src/mejl.js');
const h = await import('../src/handlers.js');
const v = await import('../src/validering.js');

let lag, mejl;
const ANV = { anna: { oid: 'u-anna', email: 'Anna@Example.se', given_name: 'Anna', family_name: 'Ek' }, bo: { oid: 'u-bo', email: 'bo@example.se' } };
sattVerifierare(async (token) => { if (!ANV[token]) throw new Error('ogiltig'); return ANV[token]; });
sattSkickare(async (till, amne) => { mejl.push({ till, amne }); });

const igar = new Date(Date.now() - 864e5).toISOString();
const imorgon = new Date(Date.now() + 864e5).toISOString();

beforeEach(() => {
  lag = skapaMinneslagring();
  sattLagring(lag);
  h.tomUtbudCache();
  mejl = [];
  lag._utbud.push(
    { id: '1', namn: 'Teologin, livet och lärandet', kurskod: 'AA101P', utbildning: 'teologi', termin: 'HT 2027', studieort: 'Örebro', publicerad: true, oppnar: igar, stanger: imorgon },
    { id: '2', namn: 'Bibel, tro och tolkning', kurskod: 'BI101P', utbildning: 'teologi', termin: 'HT 2027', studieort: 'Örebro', publicerad: true, oppnar: igar, stanger: imorgon },
    { id: '3', namn: 'Stängd kurs', kurskod: 'X', utbildning: 'fristaende', termin: 'HT 2027', publicerad: true, oppnar: igar, stanger: igar },
    { id: '4', namn: 'Opublicerad', kurskod: 'Y', utbildning: 'fristaende', termin: 'HT 2027', publicerad: false },
    { id: '5', namn: 'Vårkurs', kurskod: 'Z', utbildning: 'fristaende', termin: 'VT 2028', publicerad: true },
  );
});

function req({ token, method = 'GET', body, params = {}, query = {}, data } = {}) {
  const headers = new Headers();
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (data) headers.set('content-length', String(data.length));
  return { method, headers, params, query: new URLSearchParams(query), json: async () => body, arrayBuffer: async () => data };
}

const PNR = '19900101-0017'; // giltig kontrollsiffra
const KOMPLETT = { personnummer: PNR, telefon: '070-123 45 67', adress: 'Storgatan 1', postnummer: '702 10', postort: 'Örebro', utbildning: 'teologi', valIds: ['1', '2'] };

test('utbudet visar bara publicerat och öppet', async () => {
  const r = await h.hamtaUtbud(req());
  assert.deepEqual(r.jsonBody.map((u) => u.id), ['1', '2', '5']);
});

test('kräver inloggning', async () => {
  assert.equal((await h.minaAnsokningar(req())).status, 401);
  assert.equal((await h.minaAnsokningar(req({ token: 'falsk' }))).status, 401);
});

test('hela flödet: skapa, fylla i, ladda upp, skicka in, besked', async () => {
  const s = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: { utbildning: 'teologi' } }));
  assert.equal(s.status, 201);
  assert.equal(s.jsonBody.fornamn, 'Anna');
  assert.equal(s.jsonBody.epost, 'anna@example.se');
  const id = s.jsonBody.id;

  const tidig = await h.skickaIn(req({ token: 'anna', method: 'POST', params: { id } }));
  assert.equal(tidig.status, 400);
  assert.match(tidig.jsonBody.fel, /personnummer/);

  const u = await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id }, body: KOMPLETT }));
  assert.equal(u.status, 200, JSON.stringify(u.jsonBody));
  assert.equal(u.jsonBody.termin, 'HT 2027');
  assert.match(u.jsonBody.val, /AA101P – Teologin/);

  const pdf = Buffer.from('%PDF-1.7\n...');
  const d = await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'betyg', filnamn: '../../betyg.exe' }, data: pdf }));
  assert.equal(d.status, 201);
  assert.equal(d.jsonBody.namn, 'betyg - betyg.pdf');

  const ok = await h.skickaIn(req({ token: 'anna', method: 'POST', params: { id } }));
  assert.equal(ok.status, 200);
  assert.equal(ok.jsonBody.status, 'Inskickad');
  assert.equal(ok.jsonBody.kanAndras, false);
  assert.deepEqual(mejl.map((m) => m.amne), ['Vi har tagit emot din ansökan']);

  const andra = await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id }, body: { telefon: '1' } }));
  assert.equal(andra.status, 409);

  // Personalen begär komplettering i SharePoint
  await lag.uppdateraAnsokan(id, { status: 'Komplettering begärs', meddelande: 'Skicka betyg i matte' });
  assert.equal(await h.skickaBesked(), 1);
  assert.equal(await h.skickaBesked(), 0, 'mejlar inte samma status två gånger');
  const k = await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id }, body: { ovrigt: 'Bifogat' } }));
  assert.equal(k.status, 200);
  assert.equal(k.jsonBody.meddelande, 'Skicka betyg i matte');
  assert.equal((await h.skickaIn(req({ token: 'anna', method: 'POST', params: { id } }))).status, 200);
  assert.equal(mejl.length, 2, 'ingen ny kvittens vid komplettering');

  // Beslut
  await lag.uppdateraAnsokan(id, { status: 'Antagen' });
  assert.equal(await h.skickaBesked(), 1);
  assert.equal(mejl.at(-1).amne, 'Du är antagen till ALT');
  assert.equal(mejl.at(-1).till, 'anna@example.se');

  const sen = await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'betyg' }, data: pdf }));
  assert.equal(sen.status, 409);
});

test('andra sökande ser inte ansökan', async () => {
  const s = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }));
  const id = s.jsonBody.id;
  assert.equal((await h.uppdateraAnsokan(req({ token: 'bo', method: 'PATCH', params: { id }, body: { telefon: '0701234567' } }))).status, 404);
  assert.equal((await h.laddaUppDokument(req({ token: 'bo', method: 'POST', params: { id }, data: Buffer.from('%PDF-') }))).status, 404);
  assert.equal((await h.minaAnsokningar(req({ token: 'bo' }))).jsonBody.ansokningar.length, 0);
  assert.equal((await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id: '../1' }, body: {} }))).status, 404);
});

test('stoppar stängda kurser, blandade terminer och fel filer', async () => {
  const s = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }));
  const id = s.jsonBody.id;
  const p = (body) => h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id }, body }));
  assert.equal((await p({ valIds: ['3'] })).status, 400);
  assert.equal((await p({ valIds: ['4'] })).status, 400);
  assert.equal((await p({ valIds: ['1', '5'] })).status, 400);
  const exe = await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'betyg', filnamn: 'a.pdf' }, data: Buffer.from('MZ\x90\x00') }));
  assert.equal(exe.status, 415);
  const stor = Buffer.alloc(10 * 1024 * 1024 + 1); stor.write('%PDF-');
  assert.equal((await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'betyg' }, data: stor }))).status, 413);
  assert.equal((await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'virus' }, data: Buffer.from('%PDF-') }))).status, 400);
});

test('personnummer', () => {
  assert.equal(v.personnummer('199001010017'), PNR);
  assert.equal(v.personnummer('900101-0017', new Date('2026-12-10')), PNR);
  assert.throws(() => v.personnummer('19900101-0018'), /stämmer inte/);
  assert.throws(() => v.personnummer('19901301-0017'), /datum/);
  assert.throws(() => v.personnummer('abc'));
  assert.equal(v.personnummer('19900161-0014').slice(0, 8), '19900161'); // samordningsnummer
});

test('högst tre aktiva ansökningar, inskickade räknas också', async () => {
  const ids = [];
  for (let i = 0; i < 3; i++) {
    const r = await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: {} }));
    assert.equal(r.status, 201);
    ids.push(r.jsonBody.id);
  }
  assert.equal((await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: {} }))).status, 409);
  await lag.uppdateraAnsokan(ids[0], { status: 'Inskickad' });
  assert.equal((await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: {} }))).status, 409, 'inskickad är fortfarande aktiv');
  await lag.uppdateraAnsokan(ids[0], { status: 'Ej antagen' });
  assert.equal((await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: {} }))).status, 201, 'färdigbehandlad räknas inte');
  assert.equal((await h.minaAnsokningar(req({ token: 'bo' }))).jsonBody.maxAktiva, 3);
});

test('återkallad ansökan raderas helt, med dokument', async () => {
  const s = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: KOMPLETT }));
  const id = s.jsonBody.id;
  await h.laddaUppDokument(req({ token: 'anna', method: 'POST', params: { id }, query: { typ: 'betyg' }, data: Buffer.from('%PDF-1.7') }));
  assert.equal((await h.skickaIn(req({ token: 'anna', method: 'POST', params: { id } }))).status, 200);
  assert.equal((await h.aterta(req({ token: 'bo', method: 'POST', params: { id } }))).status, 404, 'bara den egna');
  const r = await h.aterta(req({ token: 'anna', method: 'POST', params: { id } }));
  assert.equal(r.status, 200);
  assert.deepEqual(mejl.at(-1), { till: 'antagning@altutbildning.se', amne: `Ansökan nr ${id} återkallad av sökanden` });
  assert.equal(await lag.hamtaAnsokan(id), null);
  assert.deepEqual(await lag.listaDokument(id), []);
  assert.equal((await h.minaAnsokningar(req({ token: 'anna' }))).jsonBody.ansokningar.length, 0);
});

test('beslutad ansökan kan inte raderas av sökanden', async () => {
  const s = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }));
  await lag.uppdateraAnsokan(s.jsonBody.id, { status: 'Antagen' });
  assert.equal((await h.aterta(req({ token: 'anna', method: 'POST', params: { id: s.jsonBody.id } }))).status, 409);
  assert.ok(await lag.hamtaAnsokan(s.jsonBody.id));
});

test('borttaget utkast mejlas inte till personalen', async () => {
  const id = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }))).jsonBody.id;
  assert.equal((await h.aterta(req({ token: 'anna', method: 'POST', params: { id } }))).status, 200);
  assert.equal(mejl.length, 0);
});

test('nattlig rensning: gamla utkast, återtagna och övergivna mappar', async () => {
  const gammal = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }))).jsonBody.id;
  const ny = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }))).jsonBody.id;
  const inskickad = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }))).jsonBody.id;
  const forr = new Date(Date.now() - 31 * 864e5).toISOString();
  lag._sattSkapad(gammal, forr);
  lag._sattSkapad(inskickad, forr);
  await lag.uppdateraAnsokan(inskickad, { status: 'Inskickad' });
  const lista = (await h.minaAnsokningar(req({ token: 'anna' }))).jsonBody.ansokningar;
  assert.ok(lista.find((a) => a.id === ny).raderas > new Date().toISOString());
  assert.equal(lista.find((a) => a.id === inskickad).raderas, null);
  lag._laggTillMapp('99');
  lag._laggTillMapp('Personalens mapp');
  const atertagen = (await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: {} }))).jsonBody.id;
  await lag.uppdateraAnsokan(atertagen, { status: 'Återtagen' });
  assert.deepEqual(await h.rensa(), { utkast: 1, atertagna: 1, mappar: 1 });
  assert.equal(await lag.hamtaAnsokan(atertagen), null);
  assert.deepEqual(await lag.listaDokumentmappar(), ['Personalens mapp']);
  assert.equal(await lag.hamtaAnsokan(gammal), null);
  assert.ok(await lag.hamtaAnsokan(ny));
  assert.ok(await lag.hamtaAnsokan(inskickad));
});

// ---------- Kurskatalogen ----------
const kursrad = (i) => [`AA${100 + i}P`, `Kurs ${i}`, 'Grund', 'HT1', '35', '44', 'Onsdag', '7,5', 'Halvfart', 'Ja', ''];

test('katalogen är öppen och visar bara sökbart utbud', async () => {
  lag._katalog.kurser = [kursrad(1)];
  lag._katalog.texter = [['INTRO', 'Kurskatalog']];
  const r = await h.hamtaKatalog({});
  assert.equal(r.status, 200);
  assert.deepEqual(r.jsonBody.kurser, [kursrad(1)]);
  assert.deepEqual(r.jsonBody.sokbart.map((u) => u.kurskod), ['AA101P', 'BI101P', 'Z']);
  assert.ok(!('publicerad' in r.jsonBody.sokbart[0]));
});

test('kursoversikt.json läses in, rubrikraden hoppas över och filen arkiveras', async () => {
  const rader = [['Kurskoder', 'Kursnamn'], ...Array.from({ length: 40 }, (_, i) => kursrad(i))];
  lag._katalog.importfil = JSON.stringify(rader);
  assert.deepEqual(await h.lasInKursoversikt(), { inlast: 40 });
  assert.equal(lag._katalog.kurser.length, 40);
  assert.match(lag._katalog.arkiv[0], /^kursoversikt-/);
  assert.deepEqual(await h.lasInKursoversikt(), { inlast: 0 }, 'ingen fil – inget händer');
});

test('för få kurser eller trasig fil lämnar listan Kurser orörd', async () => {
  lag._katalog.kurser = [kursrad(1)];
  lag._katalog.importfil = JSON.stringify([kursrad(2)]);
  await assert.rejects(h.lasInKursoversikt(), /bara 1 kurser/);
  lag._katalog.importfil = '{trasig';
  await assert.rejects(h.lasInKursoversikt(), /gick inte att läsa/);
  assert.deepEqual(lag._katalog.kurser, [kursrad(1)]);
  assert.equal(lag._katalog.arkiv.length, 2);
});

test('listan Kurser följer filerna i mappen Kursplaner', async () => {
  const plan = (namn) => ({ id: namn, namn, mapp: '', andrad: igar, data: Buffer.from('%PDF') });
  lag._katalog.kurser = [kursrad(1), kursrad(2), [...kursrad(3).slice(0, 9), 'Nej', 'dold för hand'], [...kursrad(4).slice(0, 9), 'Nej', '']];
  lag._katalog.kursplaner = [plan('AA101P Kurs 1 26-27.pdf'), plan('AA103P Kurs 3 26-27.pdf'), plan('AA104P Kurs 4 25-26.pdf'), plan('BI201P Ny kurs i mappen 26-27.pdf'), plan('BI201P Ny kurs i mappen 25-26.pdf'), plan('FL03 Ledaren 26-27.pdf')];
  const r = await h.synkaKurserMedKursplaner();
  assert.deepEqual(r, { dolda: 1, visade: 0, nya: 1, kursplaner: 5 });
  const k = lag._katalog.kurser;
  assert.equal(k[0][9], 'Ja', 'har kursplan – orörd');
  assert.equal(k[1][9], 'Nej', 'saknar kursplan – dold');
  assert.match(k[1][10], /Dold: ingen kursplan/);
  assert.equal(k[2][9], 'Nej', 'dold för hand lämnas');
  assert.equal(k[2][10], 'dold för hand');
  assert.equal(k[4][0], 'BI201P');
  assert.equal(k[4][1], 'Ny kurs i mappen');
  assert.equal(k[4][9], 'Ja');
  // kursplanen kommer tillbaka -> raden visas igen, och en ny körning ändrar inget
  lag._katalog.kursplaner.push(plan('AA102P Kurs 2 26-27.pdf'));
  assert.deepEqual(await h.synkaKurserMedKursplaner(), { dolda: 0, visade: 1, nya: 0, kursplaner: 6 });
  assert.equal(k[1][9], 'Nej'.replace('Nej', 'Ja'));
  assert.equal(k[1][10], '');
  assert.deepEqual(await h.synkaKurserMedKursplaner(), { dolda: 0, visade: 0, nya: 0, kursplaner: 6 });
});

test('synken rör inget när mappen är tom eller skulle dölja för många', async () => {
  lag._katalog.kurser = [kursrad(1), kursrad(2), kursrad(3)];
  assert.equal((await h.synkaKurserMedKursplaner()).andrat, 0);
  lag._katalog.kursplaner = [{ id: 'x', namn: 'AA101P Kurs 1 26-27.pdf', mapp: '', andrad: igar, data: Buffer.from('%PDF') }];
  await assert.rejects(h.synkaKurserMedKursplaner(), /skulle dölja 2 av 3/);
  assert.deepEqual(lag._katalog.kurser.map((r) => r[9]), ['Ja', 'Ja', 'Ja']);
});

test('kursöversikten skickas som PDF', async () => {
  assert.equal((await h.hamtaKursoversikt({})).status, 404);
  lag._katalog.pdf = { namn: 'Högskolekurser 2026-2027.pdf', andrad: igar, data: Buffer.from('%PDF') };
  const r = await h.hamtaKursoversikt({});
  assert.equal(r.status, 200);
  assert.equal(r.headers['content-type'], 'application/pdf');
  assert.match(r.headers['content-disposition'], /H%C3%B6gskolekurser/);
});

test('kursplanerna listas i Drive-format och PDF:en lämnas ut', async () => {
  lag._katalog.kursplaner = [
    { id: 'ABC123DEF456', namn: 'BI101P Bibel, tro och tolkning 26-27.pdf', mapp: 'Bibelvetenskap', andrad: '2026-12-01T10:00:00Z', data: Buffer.from('%PDF-1') },
  ];
  const lista = await h.hamtaKursplaner({});
  assert.equal(lista.status, 200);
  assert.deepEqual(lista.jsonBody.files, [{ id: 'sp:ABC123DEF456', name: 'BI101P Bibel, tro och tolkning 26-27.pdf', mimeType: 'application/pdf', mapp: 'Bibelvetenskap', andrad: '2026-12-01T10:00:00Z' }]);
  const pdf = await h.hamtaKursplan({ params: { id: 'sp:ABC123DEF456' } });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers['content-type'], 'application/pdf');
  assert.equal(String(pdf.body), '%PDF-1');
  assert.equal((await h.hamtaKursplan({ params: { id: 'finnsinte' } })).status, 404);
});


test('antagen tackar ja en gång, antagningen får mejl', async () => {
  const id = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: KOMPLETT }))).jsonBody.id;
  const svara = (svar, token = 'anna') => h.svaraPaErbjudande(req({ token, method: 'POST', params: { id }, body: { svar } }));
  assert.equal((await svara('ja')).status, 409, 'inte antagen än');
  await lag.uppdateraAnsokan(id, { status: 'Antagen' });
  const fore = (await h.minaAnsokningar(req({ token: 'anna' }))).jsonBody.ansokningar[0];
  assert.equal(fore.kanSvara, true);
  assert.equal((await svara('ja', 'bo')).status, 404);
  assert.equal((await svara('kanske')).status, 400);
  const r = await svara('ja');
  assert.equal(r.status, 200);
  assert.equal(r.jsonBody.svar, 'Tackat ja');
  assert.equal(r.jsonBody.kanSvara, false);
  assert.ok(r.jsonBody.svarDatum);
  assert.equal(mejl.at(-1).till, 'antagning@altutbildning.se');
  assert.match(mejl.at(-1).amne, /^Tackat ja: nr \d+ Anna Ek$/);
  assert.equal((await svara('nej')).status, 409, 'svaret låses');
  assert.equal((await lag.hamtaAnsokan(id)).svar, 'Tackat ja');
});

test('antagen kan tacka nej', async () => {
  const id = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: KOMPLETT }))).jsonBody.id;
  await lag.uppdateraAnsokan(id, { status: 'Antagen' });
  const r = await h.svaraPaErbjudande(req({ token: 'anna', method: 'POST', params: { id }, body: { svar: 'nej' } }));
  assert.equal(r.jsonBody.svar, 'Tackat nej');
  assert.match(mejl.at(-1).amne, /^Tackat nej/);
});

test('samma utbildning och termin går inte att söka två gånger', async () => {
  const forsta = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: { utbildning: 'teologi', valIds: ['1'] } }))).jsonBody.id;
  const igen = await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: { utbildning: 'teologi', valIds: ['2'] } }));
  assert.equal(igen.status, 409);
  assert.equal(igen.jsonBody.befintlig, forsta);
  // En tom ansökan går att starta, men inte att fylla med samma termin
  const andra = (await h.skapaAnsokan(req({ token: 'anna', method: 'POST', body: {} }))).jsonBody.id;
  assert.equal((await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id: andra }, body: { utbildning: 'teologi' } }))).status, 200, 'termin okänd än');
  const krock = await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id: andra }, body: { valIds: ['2'] } }));
  assert.equal(krock.status, 409);
  assert.equal(krock.jsonBody.befintlig, forsta);
  // Annan utbildning eller termin går bra, och den egna ansökan kan ändras
  assert.equal((await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id: andra }, body: { utbildning: 'fristaende', valIds: ['5'] } }))).status, 200);
  assert.equal((await h.uppdateraAnsokan(req({ token: 'anna', method: 'PATCH', params: { id: forsta }, body: { valIds: ['1', '2'] } }))).status, 200);
  // En annan sökande påverkas inte
  assert.equal((await h.skapaAnsokan(req({ token: 'bo', method: 'POST', body: { utbildning: 'teologi', valIds: ['1'] } }))).status, 201);
});

test('utbudet läses in från Excel-filen och går att söka', async () => {
  const ht26 = JSON.parse((await import('node:fs')).readFileSync(new URL('./utbud-ht26.json', import.meta.url), 'utf8'));
  lag._utbudsfiler.push({ id: 'x', namn: '2 Utbud och instruktioner ht26.xlsx', values: ht26 });
  const r = await h.lasInUtbud();
  assert.ok(r.nya > 40);
  assert.equal((await h.lasInUtbud()).nya, 0, 'andra gången ändras inget');
  const rad = (await lag.listaUtbud()).find((u) => u.kurskod === 'AA101P-Ö');
  assert.equal(rad.kalla, '2 Utbud och instruktioner ht26.xlsx');
  assert.equal(rad.termin, 'HT 2026');
});
