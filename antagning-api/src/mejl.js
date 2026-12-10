// Mejl till sökande, skickade från antagning@altutbildning.se.
// Appen får bara skicka från den brevlådan (Exchange RBAC for Applications).
import { graph } from './graph.js';
import { config } from './config.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

let skickare = async (till, amne, html) => {
  await graph('POST', `/users/${encodeURIComponent(config.avsandare)}/sendMail`, {
    json: {
      message: {
        subject: amne,
        body: { contentType: 'HTML', content: html },
        toRecipients: [{ emailAddress: { address: till } }],
      },
      saveToSentItems: true,
    },
  });
};
export function sattSkickare(fn) { skickare = fn; }

const LANK = 'https://altutbildning.se/ansokan';

function mall(a, rubrik, stycken) {
  const val = (a.val || '').split('\n').filter(Boolean).map((r) => `<li>${esc(r)}</li>`).join('');
  return `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.5;color:#1c1c1c;max-width:600px">
<p>Hej ${esc(a.fornamn)}!</p>
<h2 style="font-family:Arial Black,Arial,sans-serif;font-weight:400;font-size:20px">${esc(rubrik)}</h2>
${stycken.map((s) => `<p>${s}</p>`).join('\n')}
${val ? `<p><strong>Din ansökan (nr ${esc(a.id)})</strong></p><ul>${val}</ul>` : ''}
<p>Du ser din ansökan när du loggar in på <a href="${LANK}">altutbildning.se/ansokan</a>.</p>
<p>Frågor? Svara på det här mejlet eller skriv till antagning@altutbildning.se.</p>
<p>Varma hälsningar<br>Antagningen, Akademi för Ledarskap och Teologi</p></div>`;
}

const fritext = (t) => (t ? esc(t).replace(/\n/g, '<br>') : '');

export const MEJL = {
  mottagen: (a) => ['Vi har tagit emot din ansökan', mall(a, 'Vi har tagit emot din ansökan', [
    'Tack för din ansökan till ALT. Vi går igenom den och hör av oss om något behöver kompletteras.',
    'Du kan ladda upp fler dokument så länge ansökan inte är färdigbehandlad.',
  ])],
  'Komplettering begärs': (a) => ['Din ansökan behöver kompletteras', mall(a, 'Din ansökan behöver kompletteras', [
    'Vi behöver några fler uppgifter eller dokument innan vi kan gå vidare med din ansökan.',
    fritext(a.meddelande),
    'Logga in, gör ändringarna och skicka in ansökan igen.',
  ].filter(Boolean))],
  Antagen: (a) => ['Du är antagen till ALT', mall(a, 'Grattis, du är antagen!', [
    'Vi är glada att kunna meddela att du är antagen.',
    fritext(a.meddelande),
    'Inom kort får du information om registrering, Ladok och itslearning.',
  ].filter(Boolean))],
  Reserv: (a) => ['Besked om din ansökan till ALT', mall(a, 'Du är reserv', [
    'Du har fått en reservplats. Vi hör av oss om en plats blir ledig.',
    fritext(a.meddelande),
  ].filter(Boolean))],
  'Ej antagen': (a) => ['Besked om din ansökan till ALT', mall(a, 'Besked om din ansökan', [
    'Tyvärr kan vi inte erbjuda dig en plats den här gången.',
    fritext(a.meddelande),
    'Kontakta gärna studievägledningen om du vill prata om andra möjligheter.',
  ].filter(Boolean))],
};

export async function skicka(typ, a) {
  if (!a.epost) throw new Error('Ansökan saknar e-postadress');
  const [amne, html] = MEJL[typ](a);
  await skickare(a.epost, amne, html);
}
