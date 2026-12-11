import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tolkaUtbud, planeraUtbud, terminFranRubrik, datum, ansokningsdatum } from '../src/utbud-excel.js';

const ht26 = JSON.parse(readFileSync(new URL('./utbud-ht26.json', import.meta.url), 'utf8'));

test('termin och datum', () => {
  assert.equal(terminFranRubrik('Översikt sökbara kurser och program ht26'), 'HT 2026');
  assert.equal(terminFranRubrik('Utbud VT27'), 'VT 2027');
  assert.equal(datum('8/24/2026'), '2026-08-24');
  assert.equal(datum('46258'), '2026-08-24');
  const d = ansokningsdatum('HT 2027');
  assert.equal(d.oppnar, '2027-03-14T23:00:00.000Z');
  assert.ok(d.stanger.startsWith('2027-04-15'));
  assert.ok(ansokningsdatum('VT 2027').oppnar.startsWith('2026-10-14'));
});

test('ht26-filen blir en rad per ort', () => {
  const { termin, rader } = tolkaUtbud(ht26);
  assert.equal(termin, 'HT 2026');
  const kod = (k) => rader.find((r) => r.kurskod === k);
  // Teologiåret på fem orter
  assert.deepEqual(rader.filter((r) => r.kurskod.startsWith('60TEO-')).map((r) => r.studieort), ['Göteborg', 'Jönköping', 'Malmö', 'Stockholm', 'Örebro']);
  assert.equal(kod('60TEO-G').namn, 'Teologiåret, 60 hp (Göteborg)');
  assert.equal(kod('60TEO-G').utbildning, 'teologi');
  assert.equal(kod('60TEO-G').hp, 60);
  assert.equal(kod('60TEO-G').studietakt, '100 % eller 50 %');
  // Pastorsprogram Norr/Syd
  assert.equal(kod('180PP-NO').studieort, 'Norr (hybrid)');
  assert.equal(kod('180PP-SY').namn, 'Pastorsprogram (Syd)');
  assert.equal(kod('180PP-SY').utbildning, 'pastor');
  // Master, diakoni, fristående
  assert.equal(kod('MST120-H').utbildning, 'master');
  assert.equal(kod('DT-H').utbildning, 'diakoni');
  assert.equal(kod('AA101P-Ö').namn, 'Teologin, läran och livet, 7,5 hp (Örebro)');
  assert.equal(kod('AA101P-Ö').hp, 7.5);
  assert.equal(kod('AA101P-Ö').utbildning, 'fristaende');
  assert.equal(kod('BV207R-J'), undefined, 'J är inte markerad för BV207R');
  assert.equal(kod('BV268C-C').studieort, 'Örebro');
  assert.equal(kod('BV246H-H').studieort, 'Hybrid');
  assert.equal(kod('BV160D-D').studieort, 'Distans');
  assert.equal(kod('AA401H').utbildning, 'fristaende');
  assert.equal(kod('AA401H').hp, 10);
  assert.equal(kod('KM160D-D').studietakt, '25 %');
  assert.ok(rader.every((r) => r.publicerad && r.termin === 'HT 2026'));
  assert.ok(!rader.some((r) => /Typ av kurs|Dataverifiering/.test(r.kurskod + r.namn)));
});

test('planen behåller id, ändrar bara det som ändrats och avpublicerar borttagna', () => {
  const { rader } = tolkaUtbud(ht26);
  const fran = rader.map((r) => ({ ...r, kalla: 'utbud.xlsx' }));
  const forsta = planeraUtbud(fran, []);
  assert.equal(forsta.nya.length, rader.length);
  assert.ok(forsta.nya[0].oppnar && forsta.nya[0].stanger);
  const befintliga = forsta.nya.map((u, i) => ({ ...u, id: String(i + 1) }));
  befintliga.push({ id: '999', kurskod: 'TEST', termin: 'HT 2026', publicerad: true, kalla: '' });
  assert.deepEqual(planeraUtbud(fran, befintliga), { nya: [], uppdatera: [], dolj: [] }, 'inget ändrat');
  // Personalen flyttar sista dag i listan – den skrivs inte över
  befintliga[0].stanger = '2026-05-01T21:59:59.000Z';
  const andrad = fran.slice(1).map((r, i) => (i === 0 ? { ...r, namn: r.namn + ' NY' } : r));
  const p = planeraUtbud(andrad, befintliga);
  assert.deepEqual(p.dolj, ['1']);
  assert.deepEqual(p.uppdatera, [{ id: '2', andringar: { namn: andrad[0].namn } }]);
  assert.equal(p.nya.length, 0);
  assert.ok(!p.dolj.includes('999'), 'handskrivna rader rörs inte');
});
