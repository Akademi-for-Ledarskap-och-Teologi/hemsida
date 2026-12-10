// Kontrollerar sökandens inloggning. Webbsidan skickar ID-token från
// Entra External ID (altantagning.ciamlogin.com) i Authorization-huvudet.
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from './config.js';

let jwks;
let verifierare = null; // kan bytas ut i tester

function standardVerifierare() {
  const tid = config.ciamTenantId;
  jwks ??= createRemoteJWKSet(new URL(`https://${tid}.ciamlogin.com/${tid}/discovery/v2.0/keys`));
  return async (token) => {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://${tid}.ciamlogin.com/${tid}/v2.0`,
      audience: config.ciamClientId,
      algorithms: ['RS256'],
      clockTolerance: 60,
    });
    return payload;
  };
}

export function sattVerifierare(fn) { verifierare = fn; }

export class EjInloggad extends Error {}

// Returnerar { id, epost, fornamn, efternamn } eller kastar EjInloggad.
export async function sokande(request) {
  const h = request.headers.get('authorization') || '';
  const m = h.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  if (!m) throw new EjInloggad('Ingen inloggning');
  let claims;
  try {
    claims = await (verifierare ?? (verifierare = standardVerifierare()))(m[1]);
  } catch {
    throw new EjInloggad('Ogiltig eller utgången inloggning');
  }
  const epost = claims.email || (Array.isArray(claims.emails) && claims.emails[0]) || claims.preferred_username || '';
  if (!claims.oid) throw new EjInloggad('Token saknar användar-id');
  return {
    id: String(claims.oid),
    epost: String(epost).toLowerCase(),
    fornamn: claims.given_name || '',
    efternamn: claims.family_name || '',
  };
}
