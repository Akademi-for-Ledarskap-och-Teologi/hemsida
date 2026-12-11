// Lagring i minnet, för lokala tester. Samma gränssnitt som sharepoint.js.
// Ansökningar sparas som SharePoint-fält, så att översättningen också testas.
import { ansokanFranFalt, faltFranAnsokan } from './modell.js';

export function skapaMinneslagring() {
  let nasta = 1;
  const utbud = [];
  const ansokningar = new Map();
  const dokument = new Map();
  const katalog = { kurser: [], texter: [], pdf: null, importfil: null, arkiv: [], kursplaner: [] };
  const kopia = (o) => structuredClone(o);
  const ut = (id) => ansokanFranFalt(id, kopia(ansokningar.get(id).falt), ansokningar.get(id).andrad);

  return {
    _utbud: utbud,
    _katalog: katalog,
    async katalog() { return kopia({ kurser: katalog.kurser, texter: katalog.texter }); },
    async ersattKurser(rader) { katalog.kurser = kopia(rader); },
    async kursoversiktPdf() { return katalog.pdf; },
    async kursoversiktInfo() { return katalog.pdf && { namn: katalog.pdf.namn, andrad: katalog.pdf.andrad }; },
    async kursplaner() { return katalog.kursplaner.map(({ data, ...f }) => kopia(f)); },
    async kursplanPdf(id) { const f = katalog.kursplaner.find((k) => k.id === id); return f ? { namn: f.namn, andrad: f.andrad, data: f.data } : null; },
    async sparaKursplan(mapp, namn, data) {
      katalog.kursplaner = katalog.kursplaner.filter((k) => !(k.mapp === mapp && k.namn === namn));
      katalog.kursplaner.push({ id: `kp${nasta++}`, namn, mapp, andrad: new Date().toISOString(), data });
    },
    async lasImportfil() { return katalog.importfil ? { id: 'imp', innehall: katalog.importfil } : null; },
    async arkiveraImportfil(id, namn) { katalog.arkiv.push(namn); katalog.importfil = null; },
    async listaUtbud() { return kopia(utbud); },
    async listaAnsokningar(uid) { return (await this.allaAnsokningar()).filter((a) => a.anvandarId === uid); },
    async allaAnsokningar() { return [...ansokningar.keys()].map((id) => ut(id)); },
    async hamtaAnsokan(id) { return ansokningar.has(id) ? ut(id) : null; },
    async skapaAnsokan(a) {
      const id = String(nasta++);
      ansokningar.set(id, { falt: faltFranAnsokan(kopia(a)), andrad: new Date().toISOString() });
      return ut(id);
    },
    async uppdateraAnsokan(id, andr) {
      const r = ansokningar.get(id);
      Object.assign(r.falt, faltFranAnsokan(kopia(andr)));
      r.andrad = new Date().toISOString();
      return ut(id);
    },
    async listaDokument(id) { return kopia(dokument.get(id) || []); },
    async laggTillDokument(id, { filnamn, typ, data }) {
      const lista = dokument.get(id) || [];
      const d = { id: `f${nasta++}`, namn: filnamn, storlek: data.length, skapad: new Date().toISOString(), typ };
      lista.push(d);
      dokument.set(id, lista);
      return kopia(d);
    },
    async installera() { return ['Minneslagring behöver ingen installation']; },
  };
}
