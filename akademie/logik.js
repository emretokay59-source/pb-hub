// Reine Hilfsfunktionen ohne Zugriff auf Seite oder Netz.
export const STUFE = ['', 'Grundlagen', 'Anwenden und rechnen', 'Situationen analysieren', 'Beratung beherrschen'];

export const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const tagNr = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
const ausIso = s => { const [j, m, t] = s.split('-').map(Number); return new Date(j, m - 1, t); };
export const tageBis = (frist, heute = new Date()) => tagNr(ausIso(frist)) - tagNr(heute);

export function fristText(frist, heute = new Date()) {
  if (!frist) return 'ohne Frist';
  const n = tageBis(frist, heute);
  if (n < -1) return `seit ${-n} Tagen überfällig`;
  return { '-1': 'seit gestern überfällig', 0: 'heute fällig', 1: 'morgen fällig' }[n] ?? `noch ${n} Tage`;
}
export function vorTagen(zeit, heute = new Date()) {
  const n = tagNr(heute) - tagNr(new Date(zeit));
  return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`;
}
export const datum = z => new Date(z).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
export function isoIn(tage, heute = new Date()) {
  const d = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + tage);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-');
}

export const aufgabenSortieren = l => [...l].sort((a, b) =>
  (a.status === 'erledigt') - (b.status === 'erledigt') || (a.frist || '9999').localeCompare(b.frist || '9999'));
const TEIL = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10 };
const platz = id => { const [t, n] = id.split('-'); return (TEIL[t] || 99) * 1000 + Number(n); };
export const kapitelSortieren = l => [...l].sort((a, b) => platz(a.id) - platz(b.id));

export const titelAus = text => text.split('\n')[0].replace(/^#+\s*/, '').replace(/^[IVX]+\.\d+\s+/, '').trim();

const inl = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[prüfen([^\]]*)\]/g, '<mark>[prüfen$1]</mark>');
export function md(s) {
  let h = '', liste = false;
  for (const z of esc(s).split('\n')) {
    const t = z.trim();
    if (/^[-*] /.test(t)) { h += (liste ? '' : '<ul>') + '<li>' + inl(t.slice(2)) + '</li>'; liste = true; continue; }
    if (liste) { h += '</ul>'; liste = false; }
    const u = t.match(/^(#{1,3}) (.*)/);
    if (u) h += `<h${u[1].length + 1}>${inl(u[2])}</h${u[1].length + 1}>`; else if (t) h += '<p>' + inl(t) + '</p>';
  }
  return h + (liste ? '</ul>' : '');
}
