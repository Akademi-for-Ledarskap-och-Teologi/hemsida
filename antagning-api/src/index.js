// Kopplar anropen till Azure Functions. Logiken finns i handlers.js.
import { app } from '@azure/functions';
import * as h from './handlers.js';
import * as w from './webb/handlers.js';
import * as ig from './instagram.js';

app.http('katalog', { route: 'katalog', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaKatalog });
app.http('kursplaner', { route: 'kursplaner', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaKursplaner });
app.http('kursplan', { route: 'kursplaner/{id}', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaKursplan });
app.http('kursoversikt', { route: 'katalog/kursoversikt.pdf', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaKursoversikt });
app.http('utbud', { route: 'utbud', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaUtbud });
app.http('mina-ansokningar', { route: 'ansokningar', methods: ['GET'], authLevel: 'anonymous', handler: h.minaAnsokningar });
app.http('skapa-ansokan', { route: 'ansokningar', methods: ['POST'], authLevel: 'anonymous', handler: h.skapaAnsokan });
app.http('uppdatera-ansokan', { route: 'ansokningar/{id}', methods: ['PATCH'], authLevel: 'anonymous', handler: h.uppdateraAnsokan });
app.http('skicka-in', { route: 'ansokningar/{id}/skicka', methods: ['POST'], authLevel: 'anonymous', handler: h.skickaIn });
app.http('aterta', { route: 'ansokningar/{id}/aterta', methods: ['POST'], authLevel: 'anonymous', handler: h.aterta });
app.http('svara', { route: 'ansokningar/{id}/svar', methods: ['POST'], authLevel: 'anonymous', handler: h.svaraPaErbjudande });
app.http('dokument', { route: 'ansokningar/{id}/dokument', methods: ['POST'], authLevel: 'anonymous', handler: h.laddaUppDokument });

// Hemsidans innehåll (SharePoint-webbplatsen Hemsida)
app.http('webb-ips', { route: 'webb/ips', methods: ['GET'], authLevel: 'anonymous', handler: w.hamtaIps });
app.http('webb-filer', { route: 'webb/filer/{mapp}', methods: ['GET'], authLevel: 'anonymous', handler: w.hamtaFiler });
app.http('webb-fil', { route: 'webb/fil/{id}', methods: ['GET'], authLevel: 'anonymous', handler: w.hamtaFil });
app.http('webb-lista', { route: 'webb/{lista}', methods: ['GET'], authLevel: 'anonymous', handler: w.hamtaLista });
app.http('installera-webb', { route: 'drift/installera-webb', methods: ['POST'], authLevel: 'admin', handler: w.installeraWebb });

// Bara med Function Appens admin-nyckel (master key)
app.http('installera', { route: 'drift/installera', methods: ['POST'], authLevel: 'admin', handler: h.installera });

app.http('las-in-kursoversikt', { route: 'drift/las-in-kursoversikt', methods: ['POST'], authLevel: 'admin', handler: h.lasInKursoversiktHttp });

app.http('synka-kurser', { route: 'drift/synka-kurser', methods: ['POST'], authLevel: 'admin', handler: h.synkaKurserHttp });

// Varje kvart: listan Kurser följer filerna i Katalogdata › Kursplaner
app.timer('kurser-mot-kursplaner', {
  schedule: '0 8,23,38,53 * * * *',
  handler: async (timer, context) => {
    try { await h.synkaKurserMedKursplaner(context); } catch (e) { context.error(e); }
  },
});

// Varje kvart: läs utbudet från Excel-filen i Katalogdata/Utbud till listan Utbud
app.timer('utbud-inlasning', {
  schedule: '0 2,17,32,47 * * * *',
  handler: async (timer, context) => {
    try { await h.lasInUtbud(context); } catch (e) { context.error(e); }
  },
});
app.http('las-in-utbud', { route: 'drift/las-in-utbud', methods: ['POST'], authLevel: 'admin', handler: h.lasInUtbudHttp });

// Varje kvart: läs in en ny kursöversikt om den schemalagda tolkningen lagt en kursoversikt.json i Katalogdata
app.timer('kursoversikt-inlasning', {
  schedule: '0 5,20,35,50 * * * *',
  handler: async (timer, context) => {
    try { await h.lasInKursoversikt(context); } catch (e) { context.error(e); }
  },
});

// Var tionde minut: mejla sökande vars status ändrats i SharePoint
app.timer('besked', {
  schedule: '0 */10 * * * *',
  handler: async (timer, context) => {
    const n = await h.skickaBesked(context);
    if (n) context.log(`Skickade ${n} besked`);
  },
});

// Varje natt 03:15 (UTC): radera gamla utkast, återtagna ansökningar och övergivna dokumentmappar
app.timer('rensa', {
  schedule: '0 15 3 * * *',
  handler: async (timer, context) => {
    context.log('Rensning', JSON.stringify(await h.rensa(context)));
  },
});
// Instagramflödet på startsidan
app.http('instagram', { route: 'instagram', methods: ['GET'], authLevel: 'anonymous', handler: ig.hamtaInstagram });
app.http('instagram-fornya', { route: 'drift/instagram-fornya', methods: ['POST'], authLevel: 'admin', handler: ig.fornyaHttp });
// Måndagar 05:00 (UTC): förnya eller kontrollera Instagram-nyckeln
app.timer('instagram-nyckel', {
  schedule: '0 0 5 * * 1',
  handler: async (timer, context) => {
    try { context.log(await ig.fornyaToken(context)); } catch (e) { context.error(e); }
  },
});

app.http('rensa-nu', { route: 'drift/rensa', methods: ['POST'], authLevel: 'admin', handler: h.rensaHttp });
