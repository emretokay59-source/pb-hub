// Ansicht für den Host. Zugänge und Ergebnisse liegen nur in diesem Browser.
import * as St from './stand.js';
import { STUFE, esc, md, fristText, vorTagen, datum, isoIn, kapitelSortieren } from './logik.js';
import { $, reiter, inhalt, dialog, dialogZu, meldung, aktionen, antwortenHTML, lies, schreibe, kapitelListe, kapitelHolen, adresse, kopieren, ABBRECHEN } from './seite.js';

export const MERK = 'ausbildung-host';
const TABS = [['uebersicht', 'Übersicht'], ['kapitel', 'Kapitel']];
const STUFEN = [1, 2, 3, 4];
const wahlStufe = s => STUFEN.map(n => `<option value="${n}"${n === s ? ' selected' : ''}>${n}, ${STUFE[n]}</option>`).join('');
const kapitelLaden = async () => kapitelSortieren(await Promise.all((await kapitelListe()).map(kapitelHolen)));

export function zeigeHost(ergebnis = null) {
  let H = lies(MERK) || St.neuerHost(), P = St.uebersicht(H), tab = 'uebersicht', pid = null, K = null, kap = null, stufe = 1, raus = new Set();
  // Vor jeder Änderung neu lesen, damit ein zweites Fenster nichts überschreibt.
  const lesen = () => { H = lies(MERK) || St.neuerHost(); P = St.uebersicht(H); };
  const aendern = f => { lesen(); const r = f(H); schreibe(MERK, H); P = St.uebersicht(H); return r; };
  const wer = id => { const p = H.personen.find(x => x.id === id); if (!p) throw new St.Fehler('Diesen Zugang gibt es nicht mehr.'); return p; };
  const anzahl = s => kap.fragen.filter((q, i) => q.stufe === s && !raus.has(i)).length;
  const freie = () => K.filter(k => St.istFrei(H, k));

  const ansicht = {
    uebersicht() {
      const sp = P.reduce((n, p) => n + p.ueberfaellig, 0), of = P.reduce((n, p) => n + p.gesamt - p.erledigt, 0);
      return `<section class="band"><h1>${!P.length ? 'Lege den ersten Zugang an' : sp ? `${sp} ${sp === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} überfällig` : of ? 'Alle liegen im Zeitplan' : 'Keine offenen Aufgaben'}</h1>
        <p>${P.length ? `${of} ${of === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} offen, ${P.length} ${P.length === 1 ? 'Zugang ist' : 'Zugänge sind'} angelegt.` : 'Danach teilst du eine Aufgabe zu und bekommst einen Link zum Weitergeben. Eine Anmeldung ist nicht nötig. Azubis öffnen einfach den Link aus ihrer Nachricht.'}</p>
        <div class="row">${P.length ? '<button class="btn" data-a="zuteilen">Aufgabe zuteilen</button>' : ''}<button class="btn ${P.length ? 'ghost' : ''}" data-a="neu">Zugang anlegen</button></div></section>
      <section class="block"><h2>Wer steht wo?</h2>${P.length ? `<table><thead><tr><th>Name</th><th>Erledigt</th><th>Richtig</th><th>Zuletzt aktiv</th><th>Schwach bei</th></tr></thead><tbody>${P.map(p => `<tr>
        <td data-l="Name"><button class="link" data-a="person" data-v="${p.id}">${esc(p.name)}</button>${p.ueberfaellig ? ` <span class="rot">${p.ueberfaellig} überfällig</span>` : ''}</td>
        <td data-l="Erledigt">${p.erledigt} von ${p.gesamt}</td><td data-l="Richtig">${p.prozent === null ? '<span class="mute">noch offen</span>' : `<b>${p.prozent} %</b>`}</td>
        <td data-l="Zuletzt aktiv">${p.zuletzt ? vorTagen(p.zuletzt) : '<span class="mute">noch nie</span>'}</td><td data-l="Schwach bei">${p.schwach ? esc(p.schwach) : `<span class="mute">${p.zuletzt ? 'nichts auffällig' : 'noch offen'}</span>`}</td></tr>`).join('')}</tbody></table>
        <p class="mute">Tippe auf einen Namen, um alle Antworten zu sehen.</p>` : '<p class="mute">Noch keine Zugänge angelegt.</p>'}</section>
      ${P.length ? `<section class="block"><h2>Ergebnis einlesen</h2><p>Tippe auf den Link, den dir ein Azubi schickt, oder füge die Nachricht hier ein.</p><form class="anm" data-s="einlesen"><div><label for="ein">Nachricht oder Link</label><input id="ein" autocomplete="off" required></div><button class="btn ghost">Einlesen</button></form></section>` : ''}
      <section class="block"><h2>Stand sichern</h2><p>Alles liegt nur in diesem Browser. Mit einer Sicherung kannst du auf ein anderes Gerät umziehen oder nach einem Datenverlust weitermachen. ${H.gesichert ? `Zuletzt gesichert: ${vorTagen(H.gesichert)}.` : P.length ? '<b>Noch nie gesichert.</b>' : ''}</p>
        <div class="row">${P.length ? '<button class="btn ghost" data-a="sichern">Sicherung speichern</button>' : ''}<label class="btn ghost datei">Sicherung laden<input type="file" accept=".json,application/json" data-c="laden"></label></div></section>`;
    },
    person() {
      const p = wer(pid);
      return `<button class="btn ghost" data-a="reiter" data-v="uebersicht">Zurück zur Übersicht</button>
      <section class="block"><h1>${esc(p.name)}</h1><div class="row"><button class="btn" data-a="zuteilen" data-v="${p.id}">Aufgabe zuteilen</button>${p.aufgaben.length ? `<button class="btn ghost" data-a="link" data-v="${p.id}">Link anzeigen</button>` : ''}<button class="btn ghost" data-a="weg">Löschen</button></div></section>
      <section class="block"><h2>Aufgaben und Ergebnisse</h2>${p.aufgaben.length ? [...p.aufgaben].reverse().map(a => `<article class="eintrag"><div class="zw"><div><h3>${esc(a.titel)}</h3><p class="mute">Stufe ${a.stufe}, ${STUFE[a.stufe]}${a.status === 'offen' ? ', ' + fristText(a.frist) : ''}</p></div>${a.status === 'offen' ? `<span class="rot">${a.uebungen.length ? 'Wiederholung offen' : 'offen'}</span>` : `<button class="btn ghost" data-a="nochmal" data-v="${a.id}">Wiederholen lassen</button>`}</div>
        ${[...a.uebungen].reverse().map(u => `<div class="versuch"><p><b>${St.punkte(u)} von ${u.fragen.length} richtig</b> <span class="mute">am ${datum(u.am)}</span></p>${antwortenHTML(u)}<label for="k-${a.id}-${u.runde}">Dein Kommentar für ${esc(p.name)}</label><textarea id="k-${a.id}-${u.runde}" rows="2" maxlength="500">${esc(u.kommentar)}</textarea><button class="btn ghost" data-a="kommentar" data-v="${a.id}-${u.runde}">Kommentar speichern</button></div>`).join('')}</article>`).join('') : '<p class="mute">Noch keine Aufgabe zugeteilt.</p>'}</section>`;
    },
    kapitel() {
      if (!kap) return `<section class="block"><h2>Kapitel freigeben</h2><p>Azubis sehen nur, was du geprüft und freigegeben hast.</p><table><thead><tr><th>Kapitel</th><th>Fragen</th><th>Status</th></tr></thead><tbody>${K.map(k => {
        const s = H.frei[k.id];
        return `<tr><td data-l="Kapitel"><button class="link" data-a="kap" data-v="${k.id}">${esc(k.titel)}</button></td><td data-l="Fragen">${s ? `${k.fragen.filter(q => !s.raus.includes(St.kennung(q))).length} von ${k.fragen.length}` : k.fragen.length}</td><td data-l="Status">${!s ? '<span class="mute">zu prüfen</span>' : St.istFrei(H, k) ? '<span class="gut">freigegeben</span>' : '<span class="rot">geändert, bitte neu prüfen</span>'}</td></tr>`;
      }).join('')}</tbody></table></section>`;
      const s = H.frei[kap.id], n = anzahl(stufe);
      return `<button class="btn ghost" data-a="reiter" data-v="kapitel">Alle Kapitel</button>
      <section class="block"><h1>${esc(kap.titel)}</h1><p class="mute">${!s ? 'KI-Entwurf, noch nicht freigegeben' : St.istFrei(H, kap) ? `Freigegeben am ${datum(s.am)}` : 'Der Inhalt hat sich seit deiner Freigabe geändert. Bitte neu prüfen.'}</p><details><summary>Kapiteltext lesen</summary><div class="doc">${md(kap.text)}</div></details></section>
      <section class="block"><h2>Fragen prüfen</h2><label for="st">Stufe</label><select id="st" data-c="stufe">${wahlStufe(stufe)}</select><p class="mute" id="zahl">${zahlText(n)}</p>
        ${kap.fragen.map((q, i) => q.stufe !== stufe ? '' : `<label class="ck"><input type="checkbox" id="q${i}" data-c="frage" data-v="${i}"${raus.has(i) ? '' : ' checked'}><span>${esc(q.frage)}<span class="gut">${esc(q.optionen[q.richtig])}</span><span class="mute">${esc(q.erklaerung)}</span></span></label>`).join('')}
        <div class="row"><button class="btn" id="frei" data-a="frei"${STUFEN.some(x => anzahl(x) >= 4) ? '' : ' disabled'}>${s ? 'Auswahl neu freigeben' : 'Kapitel freigeben'}</button>${s ? '<button class="btn ghost" data-a="zurueck">Freigabe zurücknehmen</button>' : ''}</div><p class="mute">Die Freigabe gilt für den Text und alle vier Stufen.</p></section>`;
    },
  };
  const zahlText = n => `${n} von ${kap.fragen.filter(q => q.stufe === stufe).length} ausgewählt${n < 4 ? '. Unter 4 Fragen lässt sich diese Stufe nicht zuteilen.' : '. Nimm den Haken weg, wenn eine Frage nicht passt.'}`;
  const zeige = (oben = true) => { reiter(TABS, tab); inhalt(ansicht[pid ? 'person' : tab]()); if (oben) scrollTo(0, 0); };
  const linkBlock = p => { const url = adresse('a', St.lernCode(p)), n = p.aufgaben.filter(a => a.status === 'offen').length;
    return `<section class="linkblock"><h3>${esc(p.name)}</h3><p class="mute">Enthält ${n === 1 ? 'eine offene Aufgabe' : `${n} offene Aufgaben`} und deine letzten Kommentare.</p><p class="url">${esc(url)}</p><div class="row"><button class="btn" data-a="nachricht" data-v="${p.id}">Nachricht mit Link kopieren</button><button class="btn ghost" data-a="nurlink" data-v="${p.id}">Nur Link kopieren</button></div></section>`; };
  const linkDialog = (personen, kopf) => dialog(`<h2>${kopf}</h2><p>Schick jeder Person nur ihren eigenen Link, zum Beispiel per Mail oder Teams.</p>${personen.map(linkBlock).join('')}<div class="row"><button class="btn ghost" data-a="zu">Fertig</button></div>`);
  function einlesen(text) {
    const code = St.codeAus(text, 'e');
    if (!code) throw new St.Fehler('Darin ist kein Ergebnis-Link.');
    const r = aendern(h => St.ergebnisEinlesen(h, code));
    if (!r) return dialog('<h2>Der Link ist unvollständig</h2><p>Bitte kopiere die ganze Nachricht oder lass dir das Ergebnis noch einmal schicken.</p><div class="row"><button class="btn" data-a="zu">Verstanden</button></div>');
    if (!r.person) return dialog('<h2>Zugang nicht gefunden</h2><p>Dieses Ergebnis gehört zu einem Zugang, den es in diesem Browser nicht gibt. Öffne den Link in dem Browser, in dem du die Zugänge verwaltest, oder füge ihn dort unter „Ergebnis einlesen“ ein.</p><div class="row"><button class="btn" data-a="zu">Verstanden</button></div>');
    pid = r.person.id; zeige();
    meldung(r.neu ? `${r.neu === 1 ? 'Ein neues Ergebnis' : r.neu + ' neue Ergebnisse'} von ${r.person.name} übernommen.` : r.schon ? `Die Ergebnisse von ${r.person.name} waren schon da.` : `Kein passendes Ergebnis für ${r.person.name} gefunden.`);
  }

  aktionen({
    async reiter(v) { if (v === 'kapitel') K ??= await kapitelLaden(); lesen(); tab = v; pid = null; kap = null; zeige(); },
    person(v) { lesen(); wer(v); pid = v; zeige(); },
    neu() { dialog(`<form data-s="anlegen"><h2>Zugang anlegen</h2><div><label for="nn">Name oder Kürzel</label><input id="nn" maxlength="40" placeholder="z. B. Azubi 3" autocomplete="off" required><p class="mute">Ein Kürzel reicht und ist datensparsamer. Der Name steht lesbar verpackt im Link.</p></div><div class="row"><button class="btn">Anlegen</button><button type="button" class="btn ghost" data-a="zu">Abbrechen</button></div></form>`); $('#nn').focus(); },
    anlegen() { const p = aendern(h => St.personAnlegen(h, $('#nn').value)); navigator.storage?.persist?.(); pid = p.id; dialogZu(); zeige(); meldung(`${p.name} ist angelegt. Teile jetzt eine Aufgabe zu.`); },
    link(v) { linkDialog([wer(v)], 'Link zum Weitergeben'); },
    nachricht(v, knopf) { return kopieren(`Hallo, hier sind deine Aufgaben im Orbit Ausbildungsbereich. Einfach antippen, eine Anmeldung ist nicht nötig. Schick mir nach der Übung bitte dein Ergebnis, der Knopf dafür erscheint am Ende.\n\n${adresse('a', St.lernCode(wer(v)))}`, knopf); },
    nurlink(v, knopf) { return kopieren(adresse('a', St.lernCode(wer(v))), knopf); },
    einlesen() { einlesen($('#ein').value); },
    weg() { const n = esc(wer(pid).name); dialog(`<h2>${n} löschen?</h2><p>Aufgaben und alle Ergebnisse von ${n} werden in diesem Browser endgültig gelöscht. Auf dem Gerät von ${n} bleiben sie, bis sie dort gelöscht werden.</p><div class="row"><button class="btn" data-a="wegja">Endgültig löschen</button>${ABBRECHEN}</div>`); },
    wegja() { const n = wer(pid).name; aendern(h => { h.personen = h.personen.filter(p => p.id !== pid); }); pid = null; dialogZu(); zeige(); meldung(`${n} ist gelöscht.`); },
    async zuteilen(v) {
      K ??= await kapitelLaden(); lesen(); const F = freie();
      if (!F.length) return dialog('<h2>Noch kein Kapitel freigegeben</h2><p>Prüfe zuerst ein Kapitel und gib es frei. Danach kannst du es zuteilen.</p><div class="row"><button class="btn" data-a="zukapitel">Zu den Kapiteln</button>' + ABBRECHEN + '</div>');
      dialog(`<form data-s="zuja"><h2>Aufgabe zuteilen</h2><fieldset><legend>Für wen?</legend>${P.map(p => `<label class="ck"><input type="checkbox" name="wer" value="${p.id}"${p.id === v ? ' checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</fieldset>
        <div><label for="zk">Kapitel</label><select id="zk">${F.map(k => `<option value="${k.id}">${esc(k.titel)}</option>`).join('')}</select></div><div><label for="zs">Stufe</label><select id="zs">${wahlStufe(1)}</select></div>
        <div><label for="zf">Frist</label><input type="date" id="zf" value="${isoIn(7)}"><p class="mute">Leer lassen, wenn es keine Frist gibt.</p></div><div class="row"><button class="btn">Zuteilen</button><button type="button" class="btn ghost" data-a="zu">Abbrechen</button></div></form>`);
    },
    zukapitel() { dialogZu(); tab = 'kapitel'; pid = null; kap = null; zeige(); },
    zuja() {
      const w = [...document.querySelectorAll('[name=wer]:checked')].map(x => x.value);
      if (!w.length) throw new St.Fehler('Bitte mindestens eine Person auswählen.');
      const n = aendern(h => St.zuteilen(h, w, K.find(k => k.id === $('#zk').value), Number($('#zs').value), $('#zf').value));
      zeige(false); linkDialog(H.personen.filter(p => w.includes(p.id)), n ? 'Zugeteilt. Jetzt den Link verschicken' : 'Diese Aufgabe war schon offen');
    },
    kommentar(v) { const [id, runde] = v.split('-'), t = $('#k-' + v).value; aendern(() => St.kommentieren(wer(pid), id, Number(runde), t)); meldung('Gespeichert. Der Kommentar kommt mit dem nächsten Link an.'); },
    nochmal(v) { aendern(() => St.wiederholen(wer(pid), v, isoIn(7))); zeige(false); linkDialog([wer(pid)], 'Wiederholung ist offen, Frist in 7 Tagen'); },
    kap(v) { kap = K.find(k => k.id === v); stufe = 1; const s = H.frei[v]; raus = new Set(s ? kap.fragen.flatMap((q, i) => s.raus.includes(St.kennung(q)) ? [i] : []) : []); zeige(); },
    stufe(v) { stufe = Number(v); zeige(false); $('#st').focus({ preventScroll: true }); },
    frage(_, e) { const i = Number(e.dataset.v); e.checked ? raus.delete(i) : raus.add(i); $('#zahl').textContent = zahlText(anzahl(stufe)); $('#frei').disabled = !STUFEN.some(x => anzahl(x) >= 4); },
    frei() { aendern(h => St.freigeben(h, kap, kap.fragen.filter((_, i) => raus.has(i)).map(St.kennung))); kap = null; zeige(); meldung('Kapitel freigegeben. Du kannst es jetzt zuteilen.'); },
    zurueck() { aendern(h => { delete h.frei[kap.id]; }); kap = null; zeige(); meldung('Freigabe zurückgenommen. Schon verschickte Aufgaben laufen weiter.'); },
    sichern() {
      aendern(h => { h.gesichert = Date.now(); });
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(H)], { type: 'application/json' })); a.download = `orbit-ausbildung-${isoIn(0)}.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000); zeige(false);
    },
    async laden(_, e) {
      const neu = e.files[0] && St.sicherungLesen(await e.files[0].text()); e.value = '';
      if (!neu) throw new St.Fehler('Das ist keine Sicherung aus dem Ausbildungsbereich.');
      einspielen = neu; if (!H.personen.length) return this.ladenja();
      dialog(`<h2>Stand ersetzen?</h2><p>Die Sicherung enthält ${neu.personen.length} Zugänge. Sie ersetzt alles, was jetzt in diesem Browser steht (${H.personen.length} Zugänge).</p><div class="row"><button class="btn" data-a="ladenja">Ersetzen</button>${ABBRECHEN}</div>`);
    },
    ladenja() { schreibe(MERK, einspielen); lesen(); pid = null; dialogZu(); zeige(); meldung('Sicherung geladen.'); },
  });
  let einspielen = null;
  $('#raus').hidden = true;
  zeige();
  if (ergebnis) try { einlesen(ergebnis); } catch (e) { meldung(e.message); }
}
