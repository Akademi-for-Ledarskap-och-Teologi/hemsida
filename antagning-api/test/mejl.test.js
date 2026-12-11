import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEJL, aterkallad, svarat } from '../src/mejl.js';

const a = { id: '7', fornamn: 'Anna <b>', utbildning: 'pastor', termin: 'HT 2027', val: 'Pastorsprogrammet år 1\nAA101P Bibelkunskap', meddelande: 'Skicka betyg\nTack' };

test('alla mejl är HTML med logga, programfärg och escapad text', () => {
  for (const [typ, fn] of Object.entries(MEJL)) {
    const [amne, html] = fn(a);
    assert.ok(amne, typ);
    assert.match(html, /^<!DOCTYPE html>/, typ);
    assert.match(html, /ALT\+logo/, typ);
    assert.match(html, /#c07a63/, typ);
    assert.match(html, /Pastorsprogrammet/, typ);
    assert.ok(!html.includes('Anna <b>'), `${typ} escapar namnet`);
    assert.match(html, /AA101P Bibelkunskap/, typ);
  }
  assert.match(MEJL['Komplettering begärs'](a)[1], /Skicka betyg<br>Tack/);
});

test('okänd utbildning faller tillbaka på svart', () => {
  const html = MEJL.mottagen({ ...a, utbildning: '' })[1];
  assert.match(html, /Akademi för Ledarskap och Teologi/);
});

test('mejlet om återkallad ansökan escapar och visar valen', () => {
  const [amne, html] = aterkallad({ ...a, efternamn: 'Ek', status: 'Inskickad', epost: 'anna@example.se', inskickad: '2026-12-10T10:00:00Z' }, 2);
  assert.equal(amne, 'Ansökan nr 7 återkallad av sökanden');
  assert.ok(!html.includes('Anna <b>'));
  assert.match(html, /AA101P Bibelkunskap/);
  assert.match(html, /2 uppladdade dokument/);
});

test('antagningsmejlet ber om svar, personalmejlet om svaret escapar', () => {
  assert.match(MEJL.Antagen(a)[1], /Logga in och tacka ja/);
  const [amne, html] = svarat({ ...a, efternamn: 'Ek', svar: 'Tackat nej', svarDatum: '2026-12-11T09:00:00Z' });
  assert.equal(amne, 'Tackat nej: nr 7 Anna <b> Ek');
  assert.ok(!html.includes('Anna <b>'));
  assert.match(html, /reserv/);
});
