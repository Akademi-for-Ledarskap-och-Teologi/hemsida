import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MEJL } from '../src/mejl.js';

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
