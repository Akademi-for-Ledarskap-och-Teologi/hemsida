// Väljer lagringslager. Resten av backend pratar bara med det här gränssnittet,
// så SharePoint kan bytas mot en annan webbplats eller en annan lagring.
import { config } from '../config.js';
import { sharepoint } from './sharepoint.js';
import { skapaMinneslagring } from './minne.js';

let aktiv;
export function lagring() {
  if (!aktiv) aktiv = config.lagring === 'minne' ? skapaMinneslagring() : sharepoint;
  return aktiv;
}
export function sattLagring(l) { aktiv = l; }
