// Ansicht für Azubis und Praktikanten. Alles liegt auf diesem Gerät, Ergebnisse gehen als Link an Emre.
import * as St from './stand.js';
import { STUFE, esc, md, fristText, tageBis, aufgabenSortieren, kapitelSortieren, datum } from './logik.js';
import { $, reiter, inhalt, dialog, dialogZu, aktionen, antwortenHTML, lies, schreibe, kapitelHolen, adresse, kopieren, ABBRECHEN } from './seite.js';

export const MERK = 'ausbildung-lernend';
const TABS = [['aufgaben', 'Aufgaben'], ['ergebnisse', 'Ergebnisse'], ['handbuch', 'Handbuch']];

export function zeigeLernend(ende) {
  let S = lies(MERK), tab = 'aufgaben', kap = null, ub = null;
  const sichern = () => schreibe(MERK, S);
  const stufe = n => `Stufe ${n}, ${STUFE[n]}`;
  const offenZuSchicken = () => S.uebungen.filter(u => !u.geschickt).length;
  const nachricht = () => `Hallo Emre, hier sind meine Ergebnisse aus Orbit:\n\n${adresse('e', St.ergebnisCode(S))}`;
  const schicken = () => `<div class="row">${navigator.share ? '<button class="btn" data-a="teilen">Ergebnis an Emre schicken</button>' : ''}<button class="btn ${navigator.share ? 'ghost' : ''}" data-a="kopie">Nachricht an Emre kopieren</button></div>`;
  const buecher = () => kapitelSortieren([...new Map(S.aufgaben.map(a => [a.kap, { id: a.kap, titel: a.titel, text: a.text }])).values()]);

  const ansicht = {
    aufgaben() {
      const alle = aufgabenSortieren(S.aufgaben), o = alle.filter(a => a.status === 'offen');
      return `<section class="band"><h1>${o.length ? `${o.length} ${o.length === 1 ? 'Aufgabe ist' : 'Aufgaben sind'} offen` : alle.length ? 'Alles erledigt' : 'Noch keine Aufgaben'}</h1>
        <p>Hallo ${esc(S.name)}. ${o.length ? `Als Nächstes: ${esc(o[0].titel)}, ${fristText(o[0].frist)}.` : 'Sobald es etwas Neues gibt, steht es hier.'}</p>
        ${o.length ? `<div class="row"><button class="btn" data-a="start" data-v="${o[0].id}">${S.laufend[o[0].id] ? 'Übung fortsetzen' : 'Übung starten'}</button></div>` : ''}</section>
      ${S.hinweis ? '' : `<section class="block hinweis"><h2>Gut zu wissen</h2><p>Deine Antworten bleiben auf diesem Gerät, bis du Emre dein Ergebnis schickst. Emre sieht dann deine Antworten und den Zeitpunkt der Übung.</p><button class="btn ghost" data-a="hinweis">Verstanden</button></section>`}
      ${offenZuSchicken() ? `<section class="block hinweis"><h2>Noch nicht geschickt</h2><p>Emre kennt ${offenZuSchicken() === 1 ? 'ein Ergebnis' : offenZuSchicken() + ' Ergebnisse'} noch nicht.</p>${schicken()}</section>` : ''}
      ${o.length ? `<section class="block"><h2>Offen</h2><ul class="zeilen">${o.map(a => `<li><div><h3>${esc(a.titel)}</h3><p class="mute">${stufe(a.stufe)}${a.runde > 1 ? ', Wiederholung' : ''}</p></div>
        <span class="${a.frist && tageBis(a.frist) < 0 ? 'rot' : 'mute'}">${fristText(a.frist)}</span><button class="btn ghost" data-a="start" data-v="${a.id}" aria-label="${esc(a.titel)} ${S.laufend[a.id] ? 'fortsetzen' : 'starten'}">${S.laufend[a.id] ? 'Fortsetzen' : 'Starten'}</button></li>`).join('')}</ul></section>` : ''}
      ${alle.length ? `<p class="mute">${alle.length - o.length} von ${alle.length} Aufgaben erledigt.</p>` : ''}`;
    },
    ergebnisse: () => `<section class="block"><h2>Deine Ergebnisse</h2>${S.uebungen.length ? schicken() + [...S.uebungen].reverse().map(u => `<article class="eintrag"><div class="zw"><div><h3>${esc(u.titel)}</h3><p class="mute">${datum(u.am)}, ${stufe(u.stufe)}</p></div><b>${St.punkte(u)} von ${u.fragen.length} richtig</b></div>
      ${u.kommentar ? `<p class="erk"><b>Kommentar von Emre:</b> ${esc(u.kommentar)}</p>` : ''}${antwortenHTML(u)}</article>`).join('') : '<p class="mute">Hier erscheinen deine Übungen, sobald du die erste abgeschlossen hast.</p>'}</section>`,
    handbuch() {
      if (kap) return `<button class="btn ghost" data-a="reiter" data-v="handbuch">Zurück zum Handbuch</button><article class="doc">${md(kap.text)}</article>`;
      const B = buecher();
      return `<section class="block"><h2>Handbuch</h2>${B.length ? `<p>Hier stehen die Kapitel zu deinen Aufgaben.</p><ul class="zeilen">${B.map(x => `<li><h3>${esc(x.titel)}</h3><button class="btn ghost" data-a="lesen" data-v="${esc(x.id)}" aria-label="${esc(x.titel)} lesen">Lesen</button></li>`).join('')}</ul>` : '<p class="mute">Du hast noch keine Aufgabe.</p>'}</section>`;
    },
    uebung() {
      const n = ub.fragen.length;
      if (ub.i >= n) {
        const r = St.punkte(ub);
        return `<section class="band"><h1>${r} von ${n} richtig</h1><p>${esc(ub.titel)}. ${r === n ? 'Alles richtig beantwortet.' : 'Die Erklärungen findest du jederzeit unter Ergebnisse.'} Schick Emre jetzt dein Ergebnis, erst dann ist die Aufgabe bei ihm erledigt.</p>${schicken()}</section><div class="row"><button class="btn ghost" data-a="reiter" data-v="aufgaben">Zu den Aufgaben</button><button class="btn ghost" data-a="reiter" data-v="ergebnisse">Antworten ansehen</button></div>`;
      }
      const q = ub.fragen[ub.i], g = ub.antworten[ub.i], da = g !== undefined;
      return `<section class="uebung"><div class="zw mute"><span>${esc(ub.titel)}</span><span>Frage ${ub.i + 1} von ${n}</span></div><div class="bar"><i style="width:${ub.antworten.length / n * 100}%"></i></div>
        <h1 class="frage">${esc(q.frage)}</h1>${q.optionen.map((o, j) => {
          const ok = da && j === q.richtig, bad = da && j === g && !ok;
          return `<button class="opt ${ok ? 'ok' : bad ? 'bad' : ''}" data-a="antwort" data-v="${j}"${da ? ' disabled' : ''}><span>${esc(o)}</span>${ok ? '<small>richtig</small>' : bad ? '<small>deine Antwort</small>' : ''}</button>`;
        }).join('')}
        ${da ? `<p class="erk" role="status"><b>${g === q.richtig ? 'Richtig.' : 'Leider falsch.'}</b> ${esc(q.erklaerung)}</p><button class="btn" id="weiter" data-a="weiter">${ub.i + 1 < n ? 'Nächste Frage' : 'Ergebnis ansehen'}</button>` : ''}</section>
        <button class="btn ghost" data-a="reiter" data-v="aufgaben">Später weitermachen</button>`;
    },
  };
  const zeige = (oben = true) => { reiter(TABS, ub ? '' : tab); inhalt(ansicht[ub ? 'uebung' : tab]()); if (oben) scrollTo(0, 0); };

  aktionen({
    reiter(v) { S = lies(MERK) || S; tab = v; kap = null; ub = null; zeige(); },
    async lesen(v) {
      const b = buecher().find(x => x.id === v), k = await kapitelHolen(v);
      if (St.kurz(k.text) !== b.text) throw new St.Fehler('Dieses Kapitel wurde inzwischen geändert. Bitte Emre, die Aufgabe neu zuzuteilen.');
      kap = k; zeige();
    },
    hinweis() { S.hinweis = true; sichern(); zeige(false); },
    async start(v) {
      const a = S.aufgaben.find(x => x.id === v), u = St.uebungStarten(S, v, S.laufend[v] ? null : await kapitelHolen(a.kap));
      sichern(); ub = { id: v, titel: a.titel, fragen: u.fragen, antworten: u.antworten, i: u.antworten.length }; zeige();
    },
    antwort(v) { if (ub.antworten[ub.i] !== undefined) return; St.antworten(S, ub.id, ub.i, Number(v)); sichern(); zeige(false); $('#weiter')?.focus({ preventScroll: true }); },
    weiter() { ub.i++; zeige(); },
    async teilen() { try { await navigator.share({ text: nachricht() }); } catch (e) { if (e.name === 'AbortError') return; throw new St.Fehler('Teilen ging nicht. Bitte die Nachricht kopieren.'); } geschickt(); },
    async kopie(_, knopf) { await kopieren(nachricht(), knopf); geschickt(); },
    abmelden() { dialog(`<h2>Auf diesem Gerät löschen?</h2><p>Deine Aufgaben und Ergebnisse werden von diesem Gerät entfernt.${offenZuSchicken() ? ' <b>Du hast Emre noch nicht alle Ergebnisse geschickt.</b>' : ''}</p><div class="row"><button class="btn" data-a="wegja">Löschen</button>${ABBRECHEN}</div>`); },
    wegja() { schreibe(MERK, null); dialogZu(); ende(); },
  });
  function geschickt() { S.uebungen.forEach(u => { u.geschickt = true; }); sichern(); }
  $('#raus').hidden = false;
  zeige();
}
