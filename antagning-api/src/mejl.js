// Mejl till sökande, skickade från antagning@altutbildning.se.
// Appen får bara skicka från den brevlådan (Exchange RBAC for Applications).
//
// Mejlen är HTML i samma färg och form som ansökningssidan: logga överst,
// ett färgfält i utbildningens färg, en ljus ruta med texten och en knapp.
// Allt står inline och i tabeller eftersom Outlook och Gmail kräver det.
// Typsnitten (Archivo Black, EB Garamond) visas där mejlprogrammet kan
// hämta webbtypsnitt; annars faller de tillbaka på Arial Black och Georgia.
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

const LANK = process.env.ANSOKAN_LANK || 'https://altutbildning.se/ansokan';
const LOGGA = 'https://images.squarespace-cdn.com/content/v1/66daca81e2a9864d9d033ae4/64da1d60-2b6c-44f9-b6e0-270baffc9c88/ALT+logo_Vit+med+rosa.png?format=500w';

// Samma färger som programrutorna på hemsidan: [bakgrund, text]
const PROGRAM = {
  teologi: ['Teologiåret / Teologiprogrammet', '#2f575f', '#e5e3dc'],
  pastor: ['Pastorsprogrammet', '#c07a63', '#ffffff'],
  diakoni: ['Diakoniterminen', '#a6b6a1', '#1c1c1c'],
  mission: ['Missionsterminen', '#c8a24a', '#1c1c1c'],
  master: ['Masterprogrammet', '#303636', '#e5e3dc'],
  fristaende: ['Fristående kurs', '#c5c2a0', '#1c1c1c'],
};
const INK = '#1c1c1c', BG = '#ede5e0', CARD = '#fbf9f7', ACCENT = '#c07a63', MUTED = '#5a5652';
const HEAD = "'Archivo Black','Arial Black',Arial,Helvetica,sans-serif";
const BODY = "'EB Garamond',Garamond,Georgia,'Times New Roman',serif";

const fritext = (t) => (t ? esc(t).replace(/\n/g, '<br>') : '');

function knapp(text, href, bg = INK, fg = '#ffffff') {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 4px"><tr>
<td bgcolor="${bg}" style="border-radius:12px;background:${bg}">
<a href="${href}" style="display:inline-block;padding:16px 28px;font-family:${HEAD};font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:${fg};text-decoration:none;border-radius:12px">${text} &rarr;</a>
</td></tr></table>`;
}

function ruta(etikett, innehall, farg) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0"><tr>
<td style="background:#ffffff;border-radius:16px;border-left:6px solid ${farg};padding:18px 22px">
<div style="font-family:${HEAD};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${MUTED};margin-bottom:6px">${etikett}</div>
<div style="font-family:${BODY};font-size:17px;line-height:1.5;color:${INK}">${innehall}</div>
</td></tr></table>`;
}

// m: { etikett, rubrik, ingress, stycken[], meddelande?, meddelandeEtikett?, accent?, knapp? }
export function mall(a, m) {
  const [prog, farg, text] = PROGRAM[a.utbildning] || ['Akademi för Ledarskap och Teologi', INK, '#ffffff'];
  const val = (a.val || '').split('\n').filter(Boolean)
    .map((r) => `<tr><td style="padding:3px 0;font-family:${BODY};font-size:17px;color:${INK}">&bull;&nbsp; ${esc(r)}</td></tr>`).join('');
  const markering = m.accent || farg;
  return `<!DOCTYPE html>
<html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>${esc(m.rubrik)}</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&amp;family=EB+Garamond:wght@400;600&amp;display=swap" rel="stylesheet">
<style>@media (max-width:620px){.p{padding-left:24px!important;padding-right:24px!important}.h{font-size:30px!important}}</style>
</head>
<body style="margin:0;padding:0;background:${BG}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.ingress)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BG}" style="background:${BG}"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">

<tr><td class="p" bgcolor="${INK}" style="background:${INK};border-radius:24px 24px 0 0;padding:26px 40px">
<a href="https://altutbildning.se"><img src="${LOGGA}" width="96" alt="ALT – Akademi för Ledarskap och Teologi" style="display:block;width:96px;height:auto;border:0;color:#ffffff;font-family:${HEAD};font-size:20px"></a>
</td></tr>

<tr><td class="p" bgcolor="${farg}" style="background:${farg};padding:44px 40px 40px;color:${text}">
<div style="font-family:${HEAD};font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:${text};opacity:.8">${esc(m.etikett)}</div>
<h1 class="h" style="margin:12px 0 14px;font-family:${HEAD};font-weight:400;font-size:38px;line-height:1.05;letter-spacing:-.01em;text-transform:uppercase;color:${text}">${esc(m.rubrik)}</h1>
<p style="margin:0;font-family:${BODY};font-size:20px;line-height:1.4;color:${text}">${esc(m.ingress)}</p>
</td></tr>

<tr><td class="p" bgcolor="${CARD}" style="background:${CARD};padding:40px 40px 44px;font-family:${BODY};font-size:18px;line-height:1.55;color:${INK}">
<p style="margin:0 0 14px">Hej ${esc(a.fornamn)}!</p>
${m.stycken.map((s) => `<p style="margin:0 0 14px">${s}</p>`).join('\n')}
${m.meddelande ? ruta(m.meddelandeEtikett || 'Meddelande från antagningen', fritext(m.meddelande), markering) : ''}
${ruta(`Din ansökan &middot; nr ${esc(a.id)}`, `<strong style="font-weight:600">${esc(prog)}</strong>${a.termin ? ` &middot; ${esc(a.termin)}` : ''}${val ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px">${val}</table>` : ''}`, farg)}
${knapp(m.knapp || 'Logga in och se din ansökan', LANK)}
<p style="margin:26px 0 0;font-size:16px;color:${MUTED}">Frågor? Svara på det här mejlet eller skriv till <a href="mailto:antagning@altutbildning.se" style="color:${INK}">antagning@altutbildning.se</a>.</p>
<p style="margin:22px 0 0">Varma hälsningar<br><strong style="font-weight:600">Antagningen på ALT</strong></p>
</td></tr>

<tr><td class="p" bgcolor="${INK}" style="background:${INK};border-radius:0 0 24px 24px;padding:26px 40px;font-family:${BODY};font-size:15px;line-height:1.5;color:#e5e3dc">
<span style="font-family:${HEAD};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${ACCENT}">Akademi för Ledarskap och Teologi</span><br>
<a href="https://altutbildning.se" style="color:#e5e3dc">altutbildning.se</a> &middot; <a href="mailto:antagning@altutbildning.se" style="color:#e5e3dc">antagning@altutbildning.se</a>
</td></tr>

</table></td></tr></table>
</body></html>`;
}

export const MEJL = {
  mottagen: (a) => ['Vi har tagit emot din ansökan', mall(a, {
    etikett: 'Ansökan mottagen', rubrik: 'Tack för din ansökan',
    ingress: 'Vi har tagit emot din ansökan och går nu igenom den.',
    stycken: [
      'Vi hör av oss om något behöver kompletteras. Du kan ladda upp fler dokument så länge ansökan inte är färdigbehandlad.',
      'När antagningen är klar får du besked här på mejlen.',
    ],
  })],
  'Komplettering begärs': (a) => ['Din ansökan behöver kompletteras', mall(a, {
    etikett: 'Komplettering', rubrik: 'Vi behöver lite mer',
    ingress: 'Din ansökan behöver kompletteras innan vi kan gå vidare.',
    stycken: ['Logga in, gör ändringarna eller ladda upp det som saknas och skicka in ansökan igen.'],
    meddelande: a.meddelande, meddelandeEtikett: 'Det här behöver vi', accent: ACCENT,
  })],
  Antagen: (a) => ['Du är antagen till ALT', mall(a, {
    etikett: 'Besked om antagning', rubrik: 'Grattis, du är antagen!',
    ingress: 'Vi är glada att kunna välkomna dig till ALT.',
    stycken: [
      '<strong style="font-weight:600">Logga in och tacka ja till din plats</strong> så snart du kan. Där kan du också tacka nej om du inte vill ha den.',
      'När du tackat ja får du information om registrering, Ladok och itslearning. Vi ser fram emot att träffa dig!',
    ],
    meddelande: a.meddelande, knapp: 'Logga in och tacka ja',
  })],
  Reserv: (a) => ['Besked om din ansökan till ALT', mall(a, {
    etikett: 'Besked om antagning', rubrik: 'Du är reserv',
    ingress: 'Du har fått en reservplats.',
    stycken: ['Vi hör av oss så snart en plats blir ledig. Du behöver inte göra något just nu.'],
    meddelande: a.meddelande,
  })],
  'Ej antagen': (a) => ['Besked om din ansökan till ALT', mall(a, {
    etikett: 'Besked om antagning', rubrik: 'Besked om din ansökan',
    ingress: 'Tyvärr kan vi inte erbjuda dig en plats den här gången.',
    stycken: ['Kontakta gärna studievägledningen om du vill prata om andra vägar in, till exempel fristående kurser eller en senare termin.'],
    meddelande: a.meddelande,
  })],
};

export async function skicka(typ, a) {
  if (!a.epost) throw new Error('Ansökan saknar e-postadress');
  const [amne, html] = MEJL[typ](a);
  await skickare(a.epost, amne, html);
}

// Korta mejl till personalen (antagningens egen brevlåda)
function personalMejl(a, { etikett, rubrik, text, rader }) {
  const rad = ([k, v]) => (v ? `<tr><td style="padding:4px 16px 4px 0;color:${MUTED};vertical-align:top">${k}</td><td style="padding:4px 0">${v}</td></tr>` : '');
  return `<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>${esc(rubrik)}</title></head>
<body style="margin:0;padding:24px;background:${BG};font-family:${BODY};font-size:17px;line-height:1.5;color:${INK}">
<div style="max-width:600px;margin:0 auto;background:${CARD};border-radius:16px;padding:28px 32px">
<div style="font-family:${HEAD};font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${ACCENT}">${esc(etikett)}</div>
<h1 style="margin:8px 0 14px;font-family:${HEAD};font-weight:400;font-size:24px;text-transform:uppercase">Nr ${esc(a.id)} · ${esc(`${a.fornamn} ${a.efternamn ?? ''}`.trim())}</h1>
<p style="margin:0 0 16px">${text}</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="font-size:16px">
${rader.map(rad).join('\n')}
</table></div></body></html>`;
}
const tid = (iso) => (iso ? new Date(iso).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm', dateStyle: 'long', timeStyle: 'short' }) : '');
const program = (a) => (PROGRAM[a.utbildning] || [a.utbildning || ''])[0];

// När en sökande själv återkallar en inskickad ansökan.
// Ansökan och dokumenten är redan raderade, så mejlet är det enda spåret av den.
export function aterkallad(a, antalDokument = 0) {
  const amne = `Ansökan nr ${a.id} återkallad av sökanden`;
  return [amne, personalMejl(a, {
    etikett: 'Ansökan återkallad', rubrik: amne,
    text: `Sökanden har själv återkallat ansökan. Den och ${antalDokument} uppladdade dokument är raderade från SharePoint (de ligger i webbplatsens papperskorg i 93 dagar).`,
    rader: [['Status före', esc(a.status)], ['E-post', esc(a.epost)], ['Utbildning', esc(program(a))], ['Termin', esc(a.termin)],
      ['Sökt', fritext(a.val)], ['Inskickad', esc(tid(a.inskickad))], ['Återkallad', esc(tid(new Date().toISOString()))]],
  })];
}

export async function meddelaPersonalen(a, antalDokument) {
  const [amne, html] = aterkallad(a, antalDokument);
  await skickare(config.avsandare, amne, html);
}

// När en antagen tackar ja eller nej
export function svarat(a) {
  const ja = a.svar === 'Tackat ja';
  const amne = `${a.svar}: nr ${a.id} ${`${a.fornamn} ${a.efternamn ?? ''}`.trim()}`;
  return [amne, personalMejl(a, {
    etikett: a.svar, rubrik: amne,
    text: ja ? 'Den antagna har tackat ja till sin plats.' : 'Den antagna har tackat nej till sin plats. Platsen kan gå till en reserv.',
    rader: [['E-post', esc(a.epost)], ['Telefon', esc(a.telefon)], ['Utbildning', esc(program(a))], ['Termin', esc(a.termin)],
      ['Antagen till', fritext(a.val)], ['Svarade', esc(tid(a.svarDatum))]],
  })];
}

export async function meddelaSvar(a) {
  const [amne, html] = svarat(a);
  await skickare(config.avsandare, amne, html);
}
