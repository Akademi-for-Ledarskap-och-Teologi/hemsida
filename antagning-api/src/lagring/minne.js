// Lagring i minnet, för lokala tester. Samma gränssnitt som sharepoint.js.
// Ansökningar sparas som SharePoint-fält, så att översättningen också testas.
import { ansokanFranFalt, faltFranAnsokan } from './modell.js';
import { KURS_KOLUMNER } from './schema.js';

export function skapaMinneslagring() {
  let nasta = 1;
  const utbud = [];
  const ansokningar = new Map();
  const dokument = new Map();
  const katalog = { kurser: [], texter: [], pdf: null, importfil: null, arkiv: [], kursplaner: [] };
  const kopia = (o) => structuredClone(o);
  const ut = (id) => ansokanFranFalt(id, kopia(ansokningar.get(id).falt), ansokningar.get(id).andrad, ansokningar.get(id).skapad);

  return {
    _utbud: utbud,
    _katalog: katalog,
    async katalog() { return kopia({ kurser: katalog.kurser, texter: katalog.texter }); },
    async ersattKurser(rader) { katalog.kurser = kopia(rader); },
    async kurserMedId() { return katalog.kurser.map((f, i) => ({ id: String(i), f: [...f] })); },
    async uppdateraKurser({ uppdatera, nya }) {
      for (const u of uppdatera) for (const [n, v] of Object.entries(u.fields)) katalog.kurser[Number(u.id)][KURS_KOLUMNER.findIndex(([k]) => k === n)] = v;
      katalog.kurser.push(...kopia(nya));
    },
    async kursoversiktPdf() { return katalog.pdf; },
    async kursoversiktInfo() { return katalog.pdf && { namn: katalog.pdf.namn, andrad: katalog.pdf.andrad }; },
    async kursplaner() { return katalog.kursplaner.map(({ data, ...f }) => kopia(f)); },
    async kursplanPdf(id) { const f = katalog.kursplaner.find((k) => k.id === id); return f ? { namn: f.namn, andrad: f.andrad, data: f.data } : null; },
    async lasImportfil() { return katalog.importfil ? { id: 'imp', innehall: katalog.importfil } : null; },
    async arkiveraImportfil(id, namn) { katalog.arkiv.push(namn); katalog.importfil = null; },
    async listaUtbud() { return kopia(utbud); },
    _utbudsfiler: [],
    async utbudsfiler() { return kopia(this._utbudsfiler); },
    async skrivUtbud({ nya, uppdatera, dolj }) {
      for (const u of nya) utbud.push({ ...kopia(u), id: `u${nasta++}` });
      for (const { id, andringar } of uppdatera) Object.assign(utbud.find((u) => u.id === id), kopia(andringar));
      for (const id of dolj) utbud.find((u) => u.id === id).publicerad = false;
    },
    async listaAnsokningar(uid) { return (await this.allaAnsokningar()).filter((a) => a.anvandarId === uid); },
    async allaAnsokningar() { return [...ansokningar.keys()].map((id) => ut(id)); },
    async hamtaAnsokan(id) { return ansokningar.has(id) ? ut(id) : null; },
    async skapaAnsokan(a) {
      const id = String(nasta++);
      const nu = new Date().toISOString();
      ansokningar.set(id, { falt: faltFranAnsokan(kopia(a)), andrad: nu, skapad: nu });
      return ut(id);
    },
    async uppdateraAnsokan(id, andr) {
      const r = ansokningar.get(id);
      Object.assign(r.falt, faltFranAnsokan(kopia(andr)));
      r.andrad = new Date().toISOString();
      return ut(id);
    },
    async listaDokumentmappar() { return [...dokument.keys()]; },
    async raderaDokumentmapp(namn) { dokument.delete(namn); },
    _laggTillMapp(namn) { dokument.set(namn, []); },
    async raderaAnsokan(id) { ansokningar.delete(id); dokument.delete(id); },
    _sattSkapad(id, iso) { ansokningar.get(id).skapad = iso; },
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
