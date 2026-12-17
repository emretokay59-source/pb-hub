// Gemeinsames Gerüst beider Ansichten: Reiter, Meldungen, Dialog, Klicks.
import { esc, titelAus } from './logik.js';
import { Fehler } from './stand.js';
export const $ = s => document.querySelector(s);
let A = {}, laeuft = false;

export function meldung(t) {
  const d = $('#meldung'); d.hidden = false;
  d.hidePopover?.(); d.showPopover?.(); // oberste Ebene, damit die Meldung auch über einem offenen Dialog liegt
  d.textContent = t;
  clearTimeout(meldung.z); meldung.z = setTimeout(() => { d.hidePopover?.(); d.hidden = true; }, 4000);
}
export function reiter(liste, aktiv) {
  $('#nav').innerHTML = liste.map(([v, t]) => `<button data-a="reiter" data-v="${v}"${v === aktiv ? ' aria-current="page"' : ''}>${t}</button>`).join('');
}
export const inhalt = h => { $('#m').innerHTML = h; };
export function dialog(h) { $('#db').innerHTML = h; if (!$('#d').open) $('#d').showModal(); }
export const dialogZu = () => $('#d').close();
export const ABBRECHEN = '<button class="btn ghost" data-a="zu">Abbrechen</button>';

// aktionen: { name(wert, knopf) }. Während eine Aktion läuft, werden weitere Klicks nicht angenommen.
export function aktionen(a) { A = { zu: dialogZu, ...a }; }
export async function ausfuehren(name, wert, knopf) {
  if (laeuft || !A[name]) return;
  laeuft = true; document.body.setAttribute('aria-busy', 'true');
  try { await A[name](wert, knopf); } catch (e) { meldung(e instanceof Fehler ? e.message : 'Das hat nicht geklappt. Bitte noch einmal versuchen.'); if (!(e instanceof Fehler)) console.error(e); }
  finally { laeuft = false; document.body.removeAttribute('aria-busy'); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ausfuehren(b.dataset.a, b.dataset.v, b); });
document.addEventListener('change', e => { const c = e.target.dataset.c; if (c) ausfuehren(c, e.target.value, e.target); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.dataset.s) ausfuehren(e.target.dataset.s, null, e.target); });

export const antwortenHTML = u => `<details><summary>Antworten ansehen</summary><ol class="fragen">${u.fragen.map((q, i) => `<li><b>${esc(q.frage)}</b>${q.optionen.map((o, j) => {
  const wahl = j === u.antworten[i], ok = j === q.richtig;
  return `<div class="opt ${ok ? 'ok' : wahl ? 'bad' : ''}"><span>${esc(o)}</span>${wahl || ok ? `<small>${wahl ? (ok ? 'gewählt, richtig' : 'gewählt, falsch') : 'richtig'}</small>` : ''}</div>`;
}).join('')}<p class="erk">${esc(q.erklaerung)}</p></li>`).join('')}</ol></details>`;

// Speicher dieses Browsers. Schlägt das Speichern fehl, erfährt es die Person, statt still Daten zu verlieren.
export const lies = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
export function schreibe(k, v) {
  try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }
  catch { throw new Fehler('Dieser Browser speichert nichts. Bitte privates Surfen beenden oder einen anderen Browser nehmen.'); }
}

const geladen = {};
async function hole(p) {
  try { const r = await fetch('../data/kapitel/' + p + '.json', { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw 0; return await r.json(); }
  catch { throw new Fehler('Keine Verbindung. Bitte noch einmal versuchen.'); }
}
export const kapitelListe = async () => Object.keys(await hole('index'));
export async function kapitelHolen(id) {
  if (geladen[id]) return geladen[id];
  const k = await hole(id), text = k.inhalt || k.entwurf;
  return geladen[id] = { id, text, titel: titelAus(text), fragen: [1, 2, 3, 4].flatMap(s => (k.fragen?.[s] || []).map(q => ({ stufe: s, frage: q.frage, optionen: q.optionen, richtig: q.richtig, erklaerung: q.erklaerung }))) };
}

export const adresse = (art, code) => new URL('./', location.href).href + '#' + art + '=' + code;
export async function kopieren(text, knopf) {
  try { await navigator.clipboard.writeText(text); } catch { throw new Fehler('Kopieren ging nicht. Bitte den Link markieren und von Hand kopieren.'); }
  const alt = knopf.textContent; knopf.textContent = 'Kopiert'; setTimeout(() => { knopf.textContent = alt; }, 2500);
}
