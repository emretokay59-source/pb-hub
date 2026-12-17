import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../akademie/stand.js';

const frage = (s, i) => ({ stufe: s, frage: `Frage ${s}.${i} ä`, optionen: ['richtig', 'a', 'b', 'c'], richtig: 0, erklaerung: 'Weil ' + i });
const KAP = { id: 'I-1', titel: 'Grundlagen & mehr', text: '# I.1 Text', fragen: [1, 2, 3, 4].flatMap(s => Array.from({ length: 8 }, (_, i) => frage(s, i))) };
const KAP2 = { ...KAP, id: 'I-2', titel: 'Zwei', fragen: KAP.fragen.map(f => ({ ...f, frage: 'Z ' + f.frage })) };
const H = (n = 1) => { const h = S.neuerHost(); for (let i = 1; i <= n; i++) S.personAnlegen(h, 'Azubi ' + i); S.freigeben(h, KAP, [], 1); S.freigeben(h, KAP2, [], 1); return h; };
// Löst eine Aufgabe, die ersten `gut` Fragen richtig.
function loesen(l, id, kap, gut, am = 1e12) {
  const u = S.uebungStarten(l, id, kap);
  while (u.antworten.length < u.fragen.length) { const f = u.fragen[u.antworten.length]; S.antworten(l, id, u.antworten.length, u.antworten.length < gut ? f.richtig : (f.richtig + 1) % 4, am); }
}

test('Verpacken übersteht Umlaute, gekürzte und veränderte Links fallen auf', () => {
  const s = S.packen({ n: 'Jürgen 😀', t: [1, null] });
  assert.match(s, /^[\w-]+$/); assert.deepEqual(S.entpacken(s), { n: 'Jürgen 😀', t: [1, null] });
  for (const x of [s.slice(0, -1), s.slice(1), s + 'a', '', null, 'x', '%%%']) assert.equal(S.entpacken(x), null);
});
test('Name wird geprüft', () => { for (const n of ['', '  ', null, 'x'.repeat(41)]) assert.throws(() => S.personAnlegen(S.neuerHost(), n), /40 Zeichen/); });

test('zuteilen: nur freigegeben, mindestens 4 Fragen, nicht doppelt', () => {
  const h = H(2), ids = h.personen.map(p => p.id);
  assert.throws(() => S.zuteilen(h, ids, { ...KAP, id: 'II-9' }, 1, null), /nicht freigegeben/);
  S.freigeben(h, KAP, KAP.fragen.slice(0, 5).map(S.kennung), 1);
  assert.throws(() => S.zuteilen(h, ids, KAP, 1, null), /weniger als 4/);
  assert.equal(S.zuteilen(h, ids, KAP, 2, null), 2); assert.equal(S.zuteilen(h, ids, KAP, 2, null), 0);
  assert.equal(h.personen[0].aufgaben[0].fragen.length, 6);
});
test('abgewählte Fragen kommen nicht vor, geänderte Kapitel brauchen neue Freigabe', () => {
  const h = H(), raus = KAP.fragen.slice(0, 2); S.freigeben(h, KAP, raus.map(S.kennung), 1);
  S.zuteilen(h, [h.personen[0].id], KAP, 1, null);
  assert.ok(h.personen[0].aufgaben[0].fragen.every(f => !raus.some(r => r.frage === f.frage)));
  assert.throws(() => S.zuteilen(h, [h.personen[0].id], { ...KAP, text: 'neu' }, 2, null), /nicht freigegeben/);
});

test('ganzer Weg: Link, Übung, Ergebnis-Link, Übersicht', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, '2026-12-24'); S.zuteilen(h, [p.id], KAP2, 1, '2020-01-01');
  const code = S.lernCode(p); assert.ok(code.length < 1200, 'Länge ' + code.length);
  const l = S.linkUebernehmen(null, code); assert.equal(l.name, 'Azubi 1'); assert.deepEqual(l.aufgaben.map(a => [a.titel, a.frist]), [['Grundlagen & mehr', '2026-12-24'], ['Zwei', '2020-01-01']]);
  loesen(l, l.aufgaben[0].id, KAP, 3);
  assert.equal(l.aufgaben[0].status, 'erledigt'); assert.equal(S.punkte(l.uebungen[0]), 3);
  const e = S.ergebnisCode(l); assert.ok(e.length < 300);
  assert.deepEqual(S.ergebnisEinlesen(h, e), { person: p, neu: 1, schon: 0, unbekannt: 0 });
  assert.deepEqual(S.ergebnisEinlesen(h, e), { person: p, neu: 0, schon: 1, unbekannt: 0 });
  const [u] = S.uebersicht(h, new Date(2026, 11, 17));
  assert.deepEqual([u.erledigt, u.gesamt, u.prozent, u.schwach, u.ueberfaellig], [1, 2, 50, 'Grundlagen & mehr', 1]);
  const v = p.aufgaben[0].uebungen[0]; assert.equal(S.punkte(v), 3); assert.equal(v.fragen.length, 6);
});
test('ab 60 % nicht schwach, ohne Übung leer', () => {
  const h = H(2), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); const l = S.linkUebernehmen(null, S.lernCode(p)); loesen(l, l.aufgaben[0].id, KAP, 4); S.ergebnisEinlesen(h, S.ergebnisCode(l));
  const [a, b] = S.uebersicht(h); assert.equal(a.schwach, null); assert.equal(a.prozent, 67); assert.deepEqual([b.prozent, b.zuletzt, b.schwach], [null, null, null]);
});

test('erste Antwort zählt, Reihenfolge und Werte werden geprüft, Fortsetzen behält den Stand', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); const l = S.linkUebernehmen(null, S.lernCode(p)), id = l.aufgaben[0].id;
  const u = S.uebungStarten(l, id, KAP); S.antworten(l, id, 0, 2, 1); S.antworten(l, id, 0, 3, 1); S.antworten(l, id, 3, 1, 1); S.antworten(l, id, 1, 9, 1);
  assert.deepEqual(u.antworten, [2]); assert.equal(S.uebungStarten(JSON.parse(JSON.stringify(l)), id, KAP).antworten[0], 2); assert.equal(l.uebungen.length, 0);
});
test('geänderte Fragen: Aufgabe wird nicht mit falschen Fragen gestartet', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); const l = S.linkUebernehmen(null, S.lernCode(p));
  assert.throws(() => S.uebungStarten(l, l.aufgaben[0].id, { ...KAP, fragen: KAP.fragen.map(f => ({ ...f, richtig: 1 })) }), /neu zuzuteilen/);
});

test('Wiederholen und Kommentar kommen mit dem nächsten Link an', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); const alt = S.lernCode(p); let l = S.linkUebernehmen(null, alt); const id = l.aufgaben[0].id;
  loesen(l, id, KAP, 1); S.ergebnisEinlesen(h, S.ergebnisCode(l));
  S.kommentieren(p, id, 1, ' Schau noch mal '); S.wiederholen(p, id, '2027-01-01');
  l = S.linkUebernehmen(l, S.lernCode(p)); assert.equal(l.uebungen[0].kommentar, 'Schau noch mal'); assert.deepEqual([l.aufgaben.length, l.aufgaben[0].status, l.aufgaben[0].runde, l.aufgaben[0].frist], [1, 'offen', 2, '2027-01-01']);
  loesen(l, id, KAP, 6); l = S.linkUebernehmen(l, alt); assert.equal(l.aufgaben[0].status, 'erledigt'); assert.equal(l.aufgaben[0].runde, 2);
  assert.equal(S.ergebnisEinlesen(h, S.ergebnisCode(l)).neu, 1); assert.equal(p.aufgaben[0].status, 'erledigt'); assert.equal(p.aufgaben[0].uebungen.length, 2);
});

test('fremde, gelöschte und gefälschte Ergebnisse verändern nichts', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); const id = p.aufgaben[0].id, vorher = JSON.stringify(h);
  assert.equal(S.ergebnisEinlesen(h, 'kaputt'), null); assert.equal(S.ergebnisEinlesen(h, S.lernCode(p)), null);
  assert.equal(S.ergebnisEinlesen(h, S.packen({ p: 'fremd', e: [] })).person, null);
  for (const e of [[id, 1, 5, '01'], [id, 1, 5, '999999'], [id, 2, 5, '000000'], ['weg', 1, 5, '000000'], null, 'x', [id, 1, 'x', '000000']]) assert.equal(S.ergebnisEinlesen(h, S.packen({ p: p.id, e: [e] })).neu, 0);
  assert.equal(JSON.stringify(h), vorher);
});
test('kaputte Azubi-Links werden abgelehnt', () => {
  for (const x of [{}, { p: 'a', n: 'b' }, { p: 1, n: 'b', t: [], k: [] }, { p: 'a', n: 'b', t: [['x']], k: [] }, { p: 'a', n: 'b', t: [['x', '../x', 'T', 1, 0, 1, ['a'], 'b']], k: [] }]) assert.equal(S.linkUebernehmen(null, S.packen(x)), null);
});
test('Link findet sich in einer ganzen Nachricht', () => {
  assert.equal(S.codeAus('Hallo, hier:\nhttps://x.de/akademie/#e=Ab-_1 Gruß', 'e'), 'Ab-_1'); assert.equal(S.codeAus('#a=xyz', 'e'), null); assert.equal(S.codeAus('', 'e'), null);
});
test('Sicherung wird geprüft', () => {
  const h = H(); S.zuteilen(h, [h.personen[0].id], KAP, 1, null);
  assert.deepEqual(S.sicherungLesen(JSON.stringify(h)), h);
  for (const x of ['', '{}', '[]', '{"personen":1,"frei":{}}', '{"art":"orbit-ausbildung","personen":[{}],"frei":{}}']) assert.equal(S.sicherungLesen(x), null);
});
test('geändertes Kapitel: erneutes Zuteilen ersetzt die offene Aufgabe, alte Antworten werden nicht falsch gewertet', () => {
  const h = H(), p = h.personen[0]; S.zuteilen(h, [p.id], KAP, 1, null); let l = S.linkUebernehmen(null, S.lernCode(p)); const id = l.aufgaben[0].id;
  const anders = { ...KAP, text: 'neu', fragen: KAP.fragen.map(f => ({ ...f, frage: 'Neu ' + f.frage })) };
  S.freigeben(h, anders, [], 2); assert.equal(S.zuteilen(h, [p.id], anders, 1, null), 1); assert.equal(p.aufgaben.length, 1);
  loesen(l, id, KAP, 6); assert.equal(S.ergebnisEinlesen(h, S.ergebnisCode(l)).neu, 0); assert.equal(p.aufgaben[0].status, 'offen');
  l = S.linkUebernehmen(l, S.lernCode(p)); loesen(l, id, anders, 6); assert.equal(S.ergebnisEinlesen(h, S.ergebnisCode(l)).neu, 1);
});
