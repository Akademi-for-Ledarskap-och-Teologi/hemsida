// Anrop till Microsoft Graph som appen "ALT Antagning backend".
// Ingen hemlighet: den hanterade identiteten id-alt-antagning hämtar en token
// som appregistreringen litar på (federerad autentiseringsuppgift "function-mi").
import { ClientAssertionCredential, ManagedIdentityCredential } from '@azure/identity';
import { config } from './config.js';

let credential;
function hamtaCredential() {
  if (credential) return credential;
  const mi = new ManagedIdentityCredential({ clientId: config.miClientId });
  credential = new ClientAssertionCredential(config.tenantId, config.backendAppId, async () => {
    const t = await mi.getToken('api://AzureADTokenExchange/.default');
    return t.token;
  });
  return credential;
}

const BAS = 'https://graph.microsoft.com/v1.0';

export class GraphFel extends Error {
  constructor(status, text) { super(`Graph ${status}: ${text.slice(0, 500)}`); this.status = status; }
}

export async function graph(metod, sokvag, { json, body, headers = {}, raw = false } = {}) {
  const token = (await hamtaCredential().getToken('https://graph.microsoft.com/.default')).token;
  const url = sokvag.startsWith('https://') ? sokvag : BAS + sokvag;
  const h = { authorization: `Bearer ${token}`, ...headers };
  if (json !== undefined) { h['content-type'] = 'application/json'; body = JSON.stringify(json); }
  for (let forsok = 0; ; forsok++) {
    const res = await fetch(url, { method: metod, headers: h, body });
    if ((res.status === 429 || res.status === 503) && forsok < 3) {
      const vanta = Number(res.headers.get('retry-after')) || 2 ** forsok;
      await new Promise((r) => setTimeout(r, vanta * 1000));
      continue;
    }
    if (!res.ok) throw new GraphFel(res.status, await res.text());
    if (raw) return res;
    if (res.status === 204) return null;
    const typ = res.headers.get('content-type') || '';
    return typ.includes('json') ? res.json() : res.text();
  }
}

// Ladda upp en fil (upp till 10 MB) i en enda del via en uppladdningssession.
export async function laddaUpp(driveSokvag, data, mime) {
  const session = await graph('POST', `${driveSokvag}:/createUploadSession`, {
    json: { item: { '@microsoft.graph.conflictBehavior': 'rename' } },
  });
  const res = await fetch(session.uploadUrl, {
    method: 'PUT',
    headers: {
      'content-length': String(data.length),
      'content-range': `bytes 0-${data.length - 1}/${data.length}`,
      'content-type': mime,
    },
    body: data,
  });
  if (!res.ok) throw new GraphFel(res.status, await res.text());
  return res.json();
}
