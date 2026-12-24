#!/usr/bin/env python3
"""Holt Tagesschlusskurse (Yahoo Finance) und schreibt:
  data/historie/<id>.json  Verlauf bis 10 Jahre zurück
  data/markt.json          Marktübersicht (letzter Kurs, Veränderung, Mini-Verlauf) und
                           berechnete Tops/Flops je Index (Mitglieder aus tools/indizes.json)
Nur Standardbibliothek. Läuft im GitHub-Actions-Workflow .github/workflows/marktdaten.yml.
Aufruf ohne Argument: voller Lauf (10 Jahre neu). Mit "schnell": nur der letzte Monat, wird in den
vorhandenen Verlauf eingefügt (für die Aktualisierung alle 15 Minuten während der Handelszeit).
"""
import json, os, sys, time, datetime as dt, urllib.request, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')
HIST = os.path.join(DATA, 'historie')

# id, Name, Yahoo-Symbol, Gruppe, Dezimalen, Einheit
WERTE = [
    ('DAX', 'DAX', '^GDAXI', 'Deutschland', 2, ''),
    ('MDax', 'MDax', '^MDAXI', 'Deutschland', 2, ''),
    ('TecDAX', 'TecDAX', '^TECDAX', 'Deutschland', 2, ''),
    ('SDAX', 'SDAX', '^SDAXI', 'Deutschland', 2, ''),
    ('Euro_Stoxx_50', 'Euro Stoxx 50', '^STOXX50E', 'Europa', 2, ''),
    ('Stoxx_600', 'Stoxx Europe 600', '^STOXX', 'Europa', 2, ''),
    ('ATX', 'ATX (Wien)', '^ATX', 'Europa', 2, ''),
    ('SMI', 'SMI (Schweiz)', '^SSMI', 'Europa', 2, ''),
    ('CAC_40', 'CAC 40 (Paris)', '^FCHI', 'Europa', 2, ''),
    ('FTSE_100', 'FTSE 100 (London)', '^FTSE', 'Europa', 2, ''),
    ('Dow_Jones', 'Dow Jones', '^DJI', 'USA', 2, ''),
    ('SundP_500', 'S&P 500', '^GSPC', 'USA', 2, ''),
    ('Nasdaq_100', 'Nasdaq 100', '^NDX', 'USA', 2, ''),
    ('Nasdaq_Composite', 'Nasdaq Composite', '^IXIC', 'USA', 2, ''),
    ('MSCI_World', 'MSCI World (ETF, EUR)', 'EUNL.DE', 'Welt', 2, '€'),
    ('MSCI_EM', 'MSCI Emerging Markets (ETF, EUR)', 'IS3N.DE', 'Welt', 2, '€'),
    ('Nikkei_225', 'Nikkei 225', '^N225', 'Asien', 2, ''),
    ('Hang_Seng', 'Hang Seng', '^HSI', 'Asien', 2, ''),
    ('Shanghai', 'Shanghai Composite', '000001.SS', 'Asien', 2, ''),
    ('Kospi', 'Kospi', '^KS11', 'Asien', 2, ''),
    ('EUR_USD', 'Euro / US-Dollar', 'EURUSD=X', 'Devisen', 4, '$'),
    ('EUR_CHF', 'Euro / Franken', 'EURCHF=X', 'Devisen', 4, 'CHF'),
    ('EUR_GBP', 'Euro / Pfund', 'EURGBP=X', 'Devisen', 4, '£'),
    ('EUR_JPY', 'Euro / Yen', 'EURJPY=X', 'Devisen', 2, '¥'),
    ('Gold_USD', 'Gold (USD)', 'GC=F', 'Rohstoffe', 2, '$'),
    ('Silber_USD', 'Silber (USD)', 'SI=F', 'Rohstoffe', 2, '$'),
    ('Brent', 'Öl Brent', 'BZ=F', 'Rohstoffe', 2, '$'),
    ('WTI', 'Öl WTI', 'CL=F', 'Rohstoffe', 2, '$'),
    ('US_10J', 'US-Staatsanleihe 10 J.', '^TNX', 'Zinsen', 2, '%'),
    ('Bitcoin', 'Bitcoin (EUR)', 'BTC-EUR', 'Krypto', 0, '€'),
]
GRUPPEN = ['Deutschland', 'Europa', 'USA', 'Welt', 'Asien', 'Devisen', 'Rohstoffe', 'Zinsen', 'Krypto']

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
import http.cookiejar, concurrent.futures as cf, csv, io, threading
_jar = http.cookiejar.CookieJar()
_op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(_jar))
_crumb = {'v': None}
SCHNELL = len(sys.argv) > 1 and sys.argv[1] == 'schnell'
ZEIT = {}  # Symbol -> Zeitpunkt des letzten Kurses (ISO, UTC)
STAT = {'yahoo_ok': 0, 'yahoo_fehler': 0, 'stooq_ok': 0, 'stooq_fehler': 0, 'codes': {}}
_lock = threading.Lock()
START = time.time()
BUDGET = 17 * 60  # Sekunden; danach nur noch Bisheriges speichern


def _get(url, timeout=12):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': '*/*', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8'})
    with _op.open(req, timeout=timeout) as r:
        return r.read()


def _code(c):
    with _lock:
        STAT['codes'][str(c)] = STAT['codes'].get(str(c), 0) + 1


def yahoo_anmelden():
    for u in ('https://fc.yahoo.com', 'https://finance.yahoo.com/'):
        try:
            _get(u, 10)
        except Exception:
            pass
    try:
        c = _get('https://query1.finance.yahoo.com/v1/test/getcrumb', 10).decode().strip()
        if c and '<' not in c and len(c) < 40:
            _crumb['v'] = c
    except Exception as e:
        _code(getattr(e, 'code', type(e).__name__))


def yahoo(sym, rng):
    q = urllib.parse.quote(sym, safe='')
    cr = ('&crumb=' + urllib.parse.quote(_crumb['v'])) if _crumb['v'] else ''
    for host in ('query1', 'query2'):
        url = f'https://{host}.finance.yahoo.com/v8/finance/chart/{q}?range={rng}&interval=1d&includePrePost=false{cr}'
        try:
            j = json.loads(_get(url))
        except urllib.error.HTTPError as e:
            _code(e.code)
            if e.code == 404:
                return None
            time.sleep(1.5)
            continue
        except Exception as e:
            _code(type(e).__name__)
            continue
        res = (j.get('chart') or {}).get('result') or []
        if not res:
            return None
        res = res[0]
        ts = res.get('timestamp') or []
        cl = (((res.get('indicators') or {}).get('quote') or [{}])[0]).get('close') or []
        meta = res.get('meta') or {}
        off = meta.get('gmtoffset') or 0
        pts = {}
        for t, c in zip(ts, cl):
            if c is None or c != c or c <= 0:
                continue
            pts[dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date().isoformat()] = float(c)
        # aktueller Kurs bei laufendem Handel
        rp, rt = meta.get('regularMarketPrice'), meta.get('regularMarketTime')
        if isinstance(rp, (int, float)) and rp > 0 and isinstance(rt, (int, float)) and pts:
            d = dt.datetime.fromtimestamp(rt + off, dt.timezone.utc).date().isoformat()
            if d >= max(pts):
                pts[d] = float(rp)
                with _lock:
                    ZEIT[sym] = dt.datetime.fromtimestamp(rt, dt.timezone.utc).replace(microsecond=0).isoformat()
        return sorted(pts.items())
    return None


# Ersatzquelle Stooq (CSV, Tageswerte)
STOOQ = {'^GDAXI': '^dax', '^MDAXI': '^mdax', '^TECDAX': '^tdx', '^SDAXI': '^sdx', '^STOXX50E': '^stx', '^FTSE': '^ukx',
         '^FCHI': '^cac', '^SSMI': '^smi', '^ATX': '^atx', '^DJI': '^dji', '^GSPC': '^spx', '^NDX': '^ndx', '^IXIC': '^ndq',
         '^N225': '^nkx', '^HSI': '^hsi', '000001.SS': '^shc', '^KS11': '^kospi', 'EURUSD=X': 'eurusd', 'EURCHF=X': 'eurchf',
         'EURGBP=X': 'eurgbp', 'EURJPY=X': 'eurjpy', 'GC=F': 'xauusd', 'SI=F': 'xagusd', 'BZ=F': 'cb.f', 'CL=F': 'cl.f',
         '^TNX': '10usy.b', 'BTC-EUR': 'btceur', '^STOXX': '^stoxx'}


def stooq_sym(sym):
    if sym in STOOQ:
        return STOOQ[sym]
    if sym.endswith('.DE'):
        return sym[:-3].lower() + '.de'
    if '.' not in sym and '=' not in sym and '^' not in sym:
        return sym.lower().replace('-', '.') + '.us'
    return None


def stooq(sym, rng):
    s = stooq_sym(sym)
    if not s:
        return None
    tage = 3700 if rng == '10y' else 12
    d1 = (dt.date.today() - dt.timedelta(days=tage)).strftime('%Y%m%d')
    url = 'https://stooq.com/q/d/l/?s=' + urllib.parse.quote(s) + '&i=d&d1=' + d1 + '&d2=' + dt.date.today().strftime('%Y%m%d')
    try:
        txt = _get(url, 15).decode('utf-8', 'replace')
    except Exception as e:
        _code('stooq-' + str(getattr(e, 'code', type(e).__name__)))
        return None
    pts = []
    for row in csv.DictReader(io.StringIO(txt)):
        try:
            c = float(row.get('Close') or row.get('Zamkniecie') or '')
            d = row.get('Date') or row.get('Data')
            if c > 0 and d:
                pts.append((d, c))
        except ValueError:
            pass
    return sorted(pts) or None


def chart(sym, rng, interval='1d'):
    if time.time() - START > BUDGET:
        return None
    pts = None
    if STAT['yahoo_ok'] > 0 or STAT['yahoo_fehler'] < 15:
        pts = yahoo(sym, rng)
        with _lock:
            STAT['yahoo_ok' if pts else 'yahoo_fehler'] += 1
    if not pts:
        pts = stooq(sym, rng)
        with _lock:
            STAT['stooq_ok' if pts else 'stooq_fehler'] += 1
    return pts


def viele(syms, rng):
    with cf.ThreadPoolExecutor(max_workers=6) as ex:
        return dict(zip(syms, ex.map(lambda s: chart(s, rng), syms)))


def rund(v, d):
    return round(v, max(d, 2) if d else 0) if d else round(v)


def schreibe(pfad, obj):
    tmp = pfad + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, pfad)


def verlauf(pfad, pts):
    """Neue Punkte mit dem gespeicherten Verlauf zusammenführen.

    Im Schnelllauf kommt der ältere Teil aus dem Verlauf. In jedem Lauf bleiben
    gespeicherte Punkte erhalten, die jünger sind als die gelieferten: Yahoo
    liefert gelegentlich einen veralteten Datensatz ohne den letzten Handelstag,
    und der Kurs darf dadurch nicht auf den Vortag zurückspringen.
    """
    try:
        alt = json.load(open(pfad, encoding='utf-8')).get('punkte') or []
    except Exception:
        return pts, False
    ab, bis = pts[0][0], pts[-1][0]
    neuer = [(d, c) for d, c in alt if d > bis]
    vorn = [(d, c) for d, c in alt if d < ab] if SCHNELL else []
    # Lücken der letzten Tage schließen: fehlt im gelieferten Datensatz ein
    # gespeicherter Handelstag, wäre sonst der Vortageskurs (und damit die
    # Tagesveränderung) falsch.
    da = {d for d, _ in pts}
    grenze = (dt.date.fromisoformat(bis) - dt.timedelta(days=10)).isoformat()
    luecken = [(d, c) for d, c in alt if ab <= d <= bis and d >= grenze and d not in da]
    mitte = sorted(list(pts) + luecken) if luecken else list(pts)
    return vorn + mitte + neuer, bool(neuer)


def main():
    os.makedirs(HIST, exist_ok=True)
    heute = dt.date.today().isoformat()
    werte, fehler, veraltet = {}, [], []
    reihen = {}
    try:
        vorher = json.load(open(os.path.join(DATA, 'markt.json'), encoding='utf-8')).get('werte') or {}
    except Exception:
        vorher = {}
    yahoo_anmelden()
    alle = viele([w[2] for w in WERTE], '1mo' if SCHNELL else '10y')
    for wid, name, sym, gruppe, dez, einheit in WERTE:
        pts = alle.get(sym)
        if not pts or len(pts) < 2:
            fehler.append(name)
            continue
        alt = os.path.join(HIST, wid + '.json')
        pts, behalten = verlauf(alt, pts)
        if behalten:
            veraltet.append(name)
        reihen[wid] = pts
        schreibe(alt, {'id': wid, 'name': name, 'symbol': sym, 'quelle': 'Tagesschlusskurse, Yahoo Finance',
                       'dezimalen': dez, 'einheit': einheit, 'stand': pts[-1][0],
                       'punkte': [[d, rund(c, dez)] for d, c in pts]})
        (d1, c1), (d0, c0) = pts[-1], pts[-2]
        werte[wid] = {'name': name, 'gruppe': gruppe, 'dezimalen': dez, 'einheit': einheit,
                      'wert': rund(c1, dez), 'vortag': rund(c0, dez), 'datum': d1,
                      'aenderung': round((c1 / c0 - 1) * 100, 2),
                      'spark': [rund(c, dez) for _, c in pts[-23:]]}
        if behalten:
            # gelieferter Datensatz war älter: Zeitpunkt des behaltenen Kurses übernehmen
            v = vorher.get(wid) or {}
            if v.get('datum') == d1 and v.get('zeit'):
                werte[wid]['zeit'] = v['zeit']
        elif ZEIT.get(sym):
            werte[wid]['zeit'] = ZEIT[sym]
    # Gold in Euro aus Gold (USD) und EUR/USD
    if 'Gold_USD' in reihen and 'EUR_USD' in reihen:
        fx = dict(reihen['EUR_USD'])
        pts = [(d, c / fx[d]) for d, c in reihen['Gold_USD'] if d in fx and fx[d] > 0]
        if SCHNELL and pts:
            pts, _ = verlauf(os.path.join(HIST, 'Gold_EUR.json'), pts[-23:])
        if len(pts) > 1:
            schreibe(os.path.join(HIST, 'Gold_EUR.json'), {'id': 'Gold_EUR', 'name': 'Gold (EUR)', 'symbol': 'GC=F / EURUSD=X',
                     'quelle': 'Gold-Future in USD umgerechnet mit EUR/USD, Yahoo Finance', 'dezimalen': 2, 'einheit': '€',
                     'stand': pts[-1][0], 'punkte': [[d, round(c, 2)] for d, c in pts]})
            (d1, c1), (d0, c0) = pts[-1], pts[-2]
            werte['Gold_EUR'] = {'name': 'Gold (EUR)', 'gruppe': 'Rohstoffe', 'dezimalen': 2, 'einheit': '€',
                                 'wert': round(c1, 2), 'vortag': round(c0, 2), 'datum': d1,
                                 'aenderung': round((c1 / c0 - 1) * 100, 2), 'spark': [round(c, 2) for _, c in pts[-23:]]}
            if ZEIT.get('GC=F'):
                werte['Gold_EUR']['zeit'] = ZEIT['GC=F']

    # Tops und Flops aus den Indexmitgliedern
    cfg = json.load(open(os.path.join(ROOT, 'tools', 'indizes.json'), encoding='utf-8'))
    topflop = []
    cache = viele(sorted({s for ix in cfg.get('indizes', []) for s in ix['werte']}), '5d')
    for ix in cfg.get('indizes', []):
        zeilen, ohne = [], []
        for sym, nm in ix['werte'].items():
            pts = cache.get(sym)
            if not pts or len(pts) < 2:
                ohne.append(sym)
                continue
            (d1, c1), (d0, c0) = pts[-1], pts[-2]
            zeilen.append({'name': nm, 'symbol': sym, 'datum': d1, 'kurs': round(c1, 2), 'aenderung': round((c1 / c0 - 1) * 100, 2)})
        if not zeilen:
            continue
        # nur Werte vom jüngsten gemeinsamen Handelstag vergleichen
        tage = {}
        for z in zeilen:
            tage[z['datum']] = tage.get(z['datum'], 0) + 1
        tag = max(tage, key=lambda d: (tage[d], d))
        zeilen = [z for z in zeilen if z['datum'] == tag]
        zeilen.sort(key=lambda z: z['aenderung'], reverse=True)
        n = min(5, len(zeilen) // 2)
        topflop.append({'index': ix['index'], 'id': ix.get('id'), 'datum': tag, 'anzahl': len(zeilen),
                        'mitglieder': len(ix['werte']), 'ohne_daten': ohne,
                        'steigend': sum(1 for z in zeilen if z['aenderung'] > 0),
                        'fallend': sum(1 for z in zeilen if z['aenderung'] < 0),
                        'tops': zeilen[:n], 'flops': list(reversed(zeilen[-n:])),
                        'alle': [{'n': z['name'], 'k': z['kurs'], 'a': z['aenderung']} for z in zeilen]})

    print('::notice title=Marktdaten::' + json.dumps({'werte': len(werte), 'topflop': len(topflop), 'fehlend': fehler, 'crumb': bool(_crumb['v']), 'sekunden': int(time.time() - START), 'modus': 'schnell' if SCHNELL else 'voll', **STAT}, ensure_ascii=False))
    if veraltet:
        print('::warning title=Veraltete Kurse::Yahoo lieferte ältere Daten als gespeichert, letzter Stand behalten: ' + ', '.join(veraltet))
    for ix in topflop:
        if ix['anzahl'] < ix['mitglieder'] * 0.9:
            print(f"::warning title=Tops/Flops {ix['index']}::nur {ix['anzahl']} von {ix['mitglieder']} Werten; ohne Daten: {' '.join(ix['ohne_daten'])}")
    if not werte:
        print('::error title=Marktdaten::Keine Kurse erhalten, nichts geschrieben.')
        sys.exit(1)
    jetzt = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    schreibe(os.path.join(DATA, 'markt.json'), {
        'stand': jetzt, 'modus': 'schnell' if SCHNELL else 'voll', 'quelle': 'Yahoo Finance, Tagesschlusskurse und bei laufendem Handel aktuelle Kurse; Tops/Flops berechnet aus den Indexmitgliedern (Liste Stand ' + cfg.get('stand', '') + ')',
        'gruppen': [{'name': g, 'werte': [w[0] for w in WERTE if w[3] == g and w[0] in werte] + (['Gold_EUR'] if g == 'Rohstoffe' and 'Gold_EUR' in werte else [])} for g in GRUPPEN],
        'werte': werte, 'topflop': topflop, 'fehlend': fehler})
    print(f'{len(werte)} Werte, {len(topflop)} Tops/Flops-Listen, fehlend: {fehler}')


if __name__ == '__main__':
    main()
