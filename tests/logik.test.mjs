import test from 'node:test';
import assert from 'node:assert/strict';
import { fristText, aufgabenSortieren, esc, md, vorTagen, kapitelSortieren, titelAus } from '../akademie/logik.js';

test('Frist in Worten', () => {
  const h = new Date(2026, 11, 17, 23, 30);
  const faelle = { '2026-12-17': 'heute fällig', '2026-12-18': 'morgen fällig', '2026-12-20': 'noch 3 Tage', '2026-12-16': 'seit gestern überfällig', '2026-12-15': 'seit 2 Tagen überfällig' };
  for (const [f, t] of Object.entries(faelle)) assert.equal(fristText(f, h), t);
  assert.equal(fristText(null, h), 'ohne Frist');
  assert.equal(fristText('2027-04-01', new Date(2027, 2, 27)), 'noch 5 Tage'); // über die Zeitumstellung
});
test('zuletzt aktiv in Worten', () => {
  const h = new Date(2026, 11, 17, 0, 10);
  assert.equal(vorTagen(new Date(2026, 11, 16, 23, 50), h), 'gestern');
  assert.equal(vorTagen(new Date(2026, 11, 17, 0, 1), h), 'heute');
  assert.equal(vorTagen(new Date(2026, 11, 10, 12), h), 'vor 7 Tagen');
});
test('Aufgaben nach Frist, ohne Frist danach, erledigte am Ende', () => {
  const l = [{ id: 1, status: 'erledigt', frist: '2026-01-01' }, { id: 2, status: 'offen', frist: null }, { id: 3, status: 'offen', frist: '2026-12-20' }, { id: 4, status: 'offen', frist: '2026-12-18' }];
  assert.deepEqual(aufgabenSortieren(l).map(x => x.id), [4, 3, 2, 1]);
  assert.equal(l[0].id, 1);
});
test('Kapitel in natürlicher Reihenfolge', () => {
  assert.deepEqual(kapitelSortieren([{ id: 'II-10' }, { id: 'III-1' }, { id: 'II-2' }, { id: 'I-7' }]).map(x => x.id), ['I-7', 'II-2', 'II-10', 'III-1']);
});
test('HTML wird entschärft', () => {
  assert.equal(esc('<b>'), '&lt;b&gt;'); assert.equal(esc(null), '');
  assert.ok(!md('# <img src=x onerror=1>\n- <script>x</script>\n**<i>a</i>**').match(/<(img|script|i)\b/));
});
test('Kapiteltext wird gesetzt', () => {
  assert.equal(md('## A\n- **b**\n- c\nd'), '<h3>A</h3><ul><li><b>b</b></li><li>c</li></ul><p>d</p>');
  assert.equal(titelAus('# II.10 Liquiditätsmanagement\n\nText'), 'Liquiditätsmanagement');
});
