// Start: Link für Azubis (#a=), Ergebnis-Link für den Host (#e=) oder der Stand, der in diesem Browser liegt.
import { codeAus, linkUebernehmen } from './stand.js';
import { $, inhalt, reiter, aktionen, dialogZu, lies, schreibe } from './seite.js';
import { zeigeLernend, MERK as LERNEND } from './lernend.js';
import { zeigeHost, MERK as HOST } from './host.js';

function leer(titel, text) { dialogZu(); $('#raus').hidden = true; reiter([], ''); inhalt(`<section class="band"><h1>${titel}</h1><p>${text}</p></section>`); aktionen({}); }
const linkWeg = () => history.replaceState(null, '', location.pathname);
const lernend = () => zeigeLernend(() => { linkWeg(); leer('Gelöscht', 'Auf diesem Gerät ist nichts mehr gespeichert. Mit dem Link aus deiner Nachricht kannst du wieder anfangen.'); });

function start() {
  const h = location.hash;
  if (h.startsWith('#a')) {
    const l = linkUebernehmen(lies(LERNEND), codeAus(h, 'a'));
    if (!l) return leer('Der Link ist unvollständig', 'Bitte öffne ihn noch einmal aus der Nachricht oder kopiere ihn ganz.');
    try { schreibe(LERNEND, l); } catch (e) { return leer('Hier geht es leider nicht', e.message); }
    return lernend();
  }
  if (h.startsWith('#e')) { linkWeg(); return zeigeHost(h); }
  if (!lies(HOST) && lies(LERNEND)) return lernend();
  zeigeHost();
}
addEventListener('hashchange', () => { if (location.hash) location.reload(); });
start();
