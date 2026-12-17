// Der gesamte Stand liegt im Browser. Zwischen Host und Azubi wandert er nur in Links:
//   #a=  Aufgaben für eine Person (Host an Azubi)     #e=  Ergebnisse (Azubi an Host)
// Reine Funktionen ohne Zugriff auf Seite, Speicher oder Netz.
import { tageBis } from './logik.js';

export class Fehler extends Error {}

// Kurze Prüfzahl (FNV-1a). Erkennt Kopierfehler und geänderte Fragen, ist aber kein Schutz gegen Fälschung.
export function kurz(text) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
export const kennung = f => kurz(JSON.stringify([f.stufe, f.frage, f.optionen, f.richtig]));
export const kapitelSumme = k => kurz(JSON.stringify([k.text, k.fragen.map(f => [kennung(f), f.erklaerung])]));
const neueId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => b.toString(16).padStart(2, '0')).join('');

export function packen(obj) {
  const b = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return kurz(b) + b;
}
export function entpacken(code) {
  try {
    if (!/^[\w-]{9,}$/.test(code) || kurz(code.slice(8)) !== code.slice(0, 8)) return null;
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.slice(8).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
  } catch { return null; }
}
export const codeAus = (text, art) => new RegExp('#' + art + '=([\\w-]+)').exec(text || '')?.[1] ?? null;

export const punkte = u => u.antworten.filter((a, i) => a === u.fragen[i].richtig).length;
export function mischen(l) {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

// Host ---------------------------------------------------------------------
export const neuerHost = () => ({ art: 'orbit-ausbildung', personen: [], frei: {}, gesichert: null });
export function personAnlegen(h, name) {
  const n = String(name ?? '').trim();
  if (!n || n.length > 40) throw new Fehler('Bitte einen Namen mit höchstens 40 Zeichen eingeben.');
  const p = { id: neueId(), name: n, aufgaben: [] };
  h.personen.push(p); return p;
}
export function freigeben(h, kapitel, raus, am = Date.now()) { h.frei[kapitel.id] = { summe: kapitelSumme(kapitel), raus: [...raus], am }; }
export const istFrei = (h, kapitel) => h.frei[kapitel.id]?.summe === kapitelSumme(kapitel);
export const freieFragen = (h, kapitel, stufe) => istFrei(h, kapitel) ? kapitel.fragen.filter(f => f.stufe === stufe && !h.frei[kapitel.id].raus.includes(kennung(f))) : [];

export function zuteilen(h, ids, kapitel, stufe, frist) {
  if (!istFrei(h, kapitel)) throw new Fehler('Dieses Kapitel ist in der aktuellen Fassung nicht freigegeben.');
  const pool = freieFragen(h, kapitel, stufe);
  if (pool.length < 4) throw new Fehler('Diese Stufe hat weniger als 4 freigegebene Fragen.');
  let n = 0;
  for (const p of h.personen.filter(x => ids.includes(x.id))) {
    const a = p.aufgaben.find(x => x.kap === kapitel.id && x.stufe === stufe && x.status === 'offen'), text = kurz(kapitel.text);
    const fragen = mischen(pool).slice(0, 6);
    if (a) {
      const da = kapitel.fragen.map(kennung);
      if (a.text === text && a.fragen.every(f => da.includes(kennung(f)))) continue;
      a.runde++; // Inhalt hat sich geändert: neue Runde mit neuen Fragen, Antworten auf die alten zählen nicht mehr
      Object.assign(a, { titel: kapitel.titel, frist: frist || null, text, fragen, ab: a.runde });
    } else p.aufgaben.push({ id: neueId(), kap: kapitel.id, titel: kapitel.titel, stufe, frist: frist || null, runde: 1, ab: 1, status: 'offen', text, fragen, uebungen: [] });
    n++;
  }
  return n;
}
export function wiederholen(p, id, frist) {
  const a = p.aufgaben.find(x => x.id === id);
  if (a?.status === 'erledigt') { a.runde++; a.status = 'offen'; a.frist = frist; }
}
export function kommentieren(p, id, runde, text) {
  const u = p.aufgaben.find(x => x.id === id)?.uebungen.find(x => x.runde === runde);
  if (u) u.kommentar = text.trim().slice(0, 500);
}
// Enthält alle offenen Aufgaben und die letzten drei Kommentare.
export function lernCode(p) {
  const k = p.aufgaben.flatMap(a => a.uebungen.filter(u => u.kommentar).map(u => ({ am: u.am, w: [a.id, u.runde, u.kommentar] }))).sort((a, b) => b.am - a.am).slice(0, 3).map(x => x.w);
  return packen({ p: p.id, n: p.name, t: p.aufgaben.filter(a => a.status === 'offen').map(a => [a.id, a.kap, a.titel, a.stufe, a.frist || 0, a.runde, a.fragen.map(kennung), a.text]), k });
}
export function ergebnisEinlesen(h, code) {
  const d = entpacken(code);
  if (!d || typeof d.p !== 'string' || !Array.isArray(d.e)) return null;
  const person = h.personen.find(p => p.id === d.p) || null, r = { person, neu: 0, schon: 0, unbekannt: 0 };
  for (const e of person ? d.e : []) {
    const [id, runde, min, antw] = Array.isArray(e) ? e : [], a = person.aufgaben.find(x => x.id === id);
    const ok = a && Number.isInteger(runde) && runde >= a.ab && runde <= a.runde && Number.isFinite(min) && typeof antw === 'string' && antw.length === a.fragen.length
      && [...antw].every((c, i) => /\d/.test(c) && Number(c) < a.fragen[i].optionen.length);
    if (!ok) { r.unbekannt++; continue; }
    if (a.uebungen.some(u => u.runde === runde)) { r.schon++; continue; }
    a.uebungen.push({ runde, am: Math.min(min * 6e4, Date.now()), fragen: a.fragen, antworten: [...antw].map(Number), kommentar: '' });
    if (runde === a.runde) a.status = 'erledigt';
    r.neu++;
  }
  return r;
}
export function uebersicht(h, heute = new Date()) {
  return h.personen.map(p => {
    const U = p.aufgaben.flatMap(a => a.uebungen.map(u => ({ kap: a.kap, titel: a.titel, r: punkte(u), n: u.fragen.length, am: u.am }))), je = {};
    for (const u of U) { const o = je[u.kap] ??= { titel: u.titel, r: 0, n: 0 }; o.r += u.r; o.n += u.n; }
    const s = Object.values(je).sort((a, b) => a.r / a.n - b.r / b.n)[0], n = U.reduce((x, u) => x + u.n, 0);
    return { id: p.id, name: p.name, gesamt: p.aufgaben.length, erledigt: p.aufgaben.filter(a => a.status === 'erledigt').length,
      ueberfaellig: p.aufgaben.filter(a => a.status === 'offen' && a.frist && tageBis(a.frist, heute) < 0).length,
      prozent: n ? Math.round(U.reduce((x, u) => x + u.r, 0) / n * 100) : null, zuletzt: U.length ? Math.max(...U.map(u => u.am)) : null, schwach: s && s.r / s.n < .6 ? s.titel : null };
  });
}
export function sicherungLesen(text) {
  try {
    const h = JSON.parse(text);
    const ok = h.art === 'orbit-ausbildung' && h.frei && typeof h.frei === 'object' && Array.isArray(h.personen)
      && h.personen.every(p => typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.aufgaben)
        && p.aufgaben.every(a => typeof a.id === 'string' && Array.isArray(a.fragen) && Array.isArray(a.uebungen) && a.uebungen.every(u => Array.isArray(u.fragen) && Array.isArray(u.antworten))));
    return ok ? h : null;
  } catch { return null; }
}

// Azubi --------------------------------------------------------------------
const istText = (x, n) => typeof x === 'string' && x.length > 0 && x.length <= n;
const aufgabeOk = t => Array.isArray(t) && istText(t[0], 20) && /^[IVX]+-\d+$/.test(t[1]) && istText(t[2], 200) && [1, 2, 3, 4].includes(t[3])
  && (t[4] === 0 || /^\d{4}-\d\d-\d\d$/.test(t[4])) && Number.isInteger(t[5]) && t[5] >= 1 && Array.isArray(t[6]) && t[6].length >= 1 && t[6].every(x => istText(x, 8)) && istText(t[7], 8);

// Führt einen Link mit dem Stand auf diesem Gerät zusammen. Ein alter Link nimmt nichts zurück.
export function linkUebernehmen(alt, code) {
  const d = entpacken(code);
  if (!d || !istText(d.p, 20) || !istText(d.n, 40) || !Array.isArray(d.t) || !Array.isArray(d.k) || !d.t.every(aufgabeOk)) return null;
  const l = alt?.id === d.p ? alt : { id: d.p, name: d.n, hinweis: false, aufgaben: [], laufend: {}, uebungen: [] };
  l.name = d.n;
  for (const [id, kap, titel, stufe, frist, runde, fragen, text] of d.t) {
    const a = l.aufgaben.find(x => x.id === id);
    if (a && a.runde >= runde) continue;
    const neu = { id, kap, titel, stufe, frist: frist || null, runde, fragen, text, status: 'offen' };
    a ? Object.assign(a, neu) : l.aufgaben.push(neu); delete l.laufend[id];
  }
  for (const k of d.k) if (Array.isArray(k) && istText(k[2], 500)) { const u = l.uebungen.find(x => x.id === k[0] && x.runde === k[1]); if (u) u.kommentar = k[2]; }
  return l;
}
export function uebungStarten(l, id, kapitel) {
  if (l.laufend[id]) return l.laufend[id];
  const a = l.aufgaben.find(x => x.id === id);
  const f = a.fragen.map(k => kapitel.fragen.find(q => kennung(q) === k));
  if (f.some(x => !x)) throw new Fehler('Diese Fragen wurden inzwischen geändert. Bitte Emre, die Aufgabe neu zuzuteilen.');
  // platz und wahl merken die ursprüngliche Reihenfolge, damit das Ergebnis beim Host wieder passt.
  return l.laufend[id] = { antworten: [], fragen: mischen(f.map((q, platz) => { const wahl = mischen(q.optionen.map((_, i) => i)); return { platz, wahl, frage: q.frage, optionen: wahl.map(i => q.optionen[i]), richtig: wahl.indexOf(q.richtig), erklaerung: q.erklaerung }; })) };
}
export function antworten(l, id, nr, auswahl, am = Date.now()) {
  const u = l.laufend[id], a = l.aufgaben.find(x => x.id === id);
  if (!u || nr !== u.antworten.length || !u.fragen[nr]?.optionen[auswahl]) return;
  u.antworten.push(auswahl);
  if (u.antworten.length < u.fragen.length) return;
  l.uebungen.push({ id, runde: a.runde, titel: a.titel, stufe: a.stufe, am, fragen: u.fragen, antworten: u.antworten, kommentar: '', geschickt: false });
  delete l.laufend[id]; a.status = 'erledigt';
}
// Enthält immer die letzten 20 Ergebnisse. Doppelt geschickte erkennt der Host.
export function ergebnisCode(l) {
  return packen({ p: l.id, e: l.uebungen.slice(-20).map(u => {
    const antw = []; u.fragen.forEach((f, i) => { antw[f.platz] = f.wahl[u.antworten[i]]; });
    return [u.id, u.runde, Math.floor(u.am / 6e4), antw.join('')];
  }) });
}
