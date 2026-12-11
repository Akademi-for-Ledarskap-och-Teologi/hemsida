// Översättning mellan backendens objekt och SharePoint-kolumnerna.
// Samma objektform används av alla lagringslager.

export function utbudFranFalt(id, f) {
  return {
    id: String(id),
    namn: f.Title || '',
    kurskod: f.Kurskod || '',
    utbildning: f.Utbildning || '',
    termin: f.Termin || '',
    studieort: f.Studieort || '',
    studietakt: f.Studietakt || '',
    hp: f.Hp ?? null,
    oppnar: f.Oppnar || null,
    stanger: f.Stanger || null,
    publicerad: f.Publicerad === true,
    kalla: f.Kalla || '',
  };
}

export function faltFranUtbud(u) {
  const karta = { namn: 'Title', kurskod: 'Kurskod', utbildning: 'Utbildning', termin: 'Termin', studieort: 'Studieort',
    studietakt: 'Studietakt', hp: 'Hp', oppnar: 'Oppnar', stanger: 'Stanger', publicerad: 'Publicerad', kalla: 'Kalla' };
  const f = {};
  for (const [k, kol] of Object.entries(karta)) if (u[k] !== undefined) f[kol] = u[k];
  return f;
}

export function arOppet(u, nu = new Date()) {
  if (!u.publicerad) return false;
  if (u.oppnar && new Date(u.oppnar) > nu) return false;
  if (u.stanger && new Date(u.stanger) < nu) return false;
  return true;
}

const FALT = {
  epost: 'Epost', fornamn: 'Fornamn', efternamn: 'Efternamn', personnummer: 'Personnummer',
  telefon: 'Telefon', adress: 'Adress', postnummer: 'Postnummer', postort: 'Postort',
  utbildning: 'Utbildning', termin: 'Termin', val: 'Val', studieort: 'Studieort',
  studietakt: 'Studietakt', ovrigt: 'Ovrigt', status: 'Status', inskickad: 'Inskickad',
  meddelande: 'Meddelande', mejladStatus: 'MejladStatus', svarSkickatDatum: 'SvarSkickatDatum',
  anvandarId: 'AnvandarId', svar: 'Svar', svarDatum: 'SvarDatum',
};

export function ansokanFranFalt(id, f, andrad, skapad) {
  const a = { id: String(id), andrad: andrad || null, skapad: skapad || andrad || null };
  for (const [k, kol] of Object.entries(FALT)) a[k] = f[kol] ?? '';
  a.valIds = (f.ValIds || '').split(',').filter(Boolean);
  a.inskickad ||= null;
  a.svarSkickatDatum ||= null;
  a.svarDatum ||= null;
  return a;
}

export function faltFranAnsokan(a) {
  const f = {};
  for (const [k, kol] of Object.entries(FALT)) if (a[k] !== undefined) f[kol] = a[k];
  if (a.valIds !== undefined) f.ValIds = a.valIds.join(',');
  if (a.fornamn !== undefined || a.efternamn !== undefined) f.Title = `${a.fornamn ?? ''} ${a.efternamn ?? ''}`.trim();
  return f;
}
