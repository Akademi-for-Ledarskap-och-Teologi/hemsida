// Kopplar anropen till Azure Functions. Logiken finns i handlers.js.
import { app } from '@azure/functions';
import * as h from './handlers.js';

app.http('utbud', { route: 'utbud', methods: ['GET'], authLevel: 'anonymous', handler: h.hamtaUtbud });
app.http('mina-ansokningar', { route: 'ansokningar', methods: ['GET'], authLevel: 'anonymous', handler: h.minaAnsokningar });
app.http('skapa-ansokan', { route: 'ansokningar', methods: ['POST'], authLevel: 'anonymous', handler: h.skapaAnsokan });
app.http('uppdatera-ansokan', { route: 'ansokningar/{id}', methods: ['PATCH'], authLevel: 'anonymous', handler: h.uppdateraAnsokan });
app.http('skicka-in', { route: 'ansokningar/{id}/skicka', methods: ['POST'], authLevel: 'anonymous', handler: h.skickaIn });
app.http('aterta', { route: 'ansokningar/{id}/aterta', methods: ['POST'], authLevel: 'anonymous', handler: h.aterta });
app.http('dokument', { route: 'ansokningar/{id}/dokument', methods: ['POST'], authLevel: 'anonymous', handler: h.laddaUppDokument });

// Bara med Function Appens admin-nyckel (master key)
app.http('installera', { route: 'drift/installera', methods: ['POST'], authLevel: 'admin', handler: h.installera });

// Var tionde minut: mejla sökande vars status ändrats i SharePoint
app.timer('besked', {
  schedule: '0 */10 * * * *',
  handler: async (timer, context) => {
    const n = await h.skickaBesked(context);
    if (n) context.log(`Skickade ${n} besked`);
  },
});
