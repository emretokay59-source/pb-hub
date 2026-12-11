#!/usr/bin/env python3
"""Holt Tagesschlusskurse (Yahoo Finance) und schreibt:
  data/historie/<id>.json  Verlauf bis 10 Jahre zurück
  data/markt.json          Marktübersicht (letzter Kurs, Veränderung, Mini-Verlauf) und
                           berechnete Tops/Flops je Index (Mitglieder aus tools/indizes.json)
Nur Standardbibliothek. Läuft im GitHub-Actions-Workflow .github/workflows/marktdaten.yml.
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

UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36'


def chart(sym, rng, interval='1d'):
    q = urllib.parse.quote(sym, safe='')
    for host in ('query1', 'query2'):
        url = f'https://{host}.finance.yahoo.com/v8/finance/chart/{q}?range={rng}&interval={interval}&includePrePost=false'
        for versuch in range(3):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json'})
                with urllib.request.urlopen(req, timeout=30) as r:
                    j = json.load(r)
                res = (j.get('chart') or {}).get('result') or []
                if not res:
                    return None
                res = res[0]
                ts = res.get('timestamp') or []
                q0 = ((res.get('indicators') or {}).get('quote') or [{}])[0]
                cl = q0.get('close') or []
                off = (res.get('meta') or {}).get('gmtoffset') or 0
                pts = {}
                for t, c in zip(ts, cl):
                    if c is None or c != c or c <= 0:
                        continue
                    d = dt.datetime.fromtimestamp(t + off, dt.timezone.utc).date().isoformat()
                    pts[d] = float(c)  # letzter Wert des Tages gewinnt
                return sorted(pts.items())
            except urllib.error.HTTPError as e:
                if e.code == 404:
                    return None
                time.sleep(2 + versuch * 3)
            except Exception:
                time.sleep(2 + versuch * 3)
    return None


def rund(v, d):
    return round(v, max(d, 2) if d else 0) if d else round(v)


def schreibe(pfad, obj):
    tmp = pfad + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, pfad)


def main():
    os.makedirs(HIST, exist_ok=True)
    heute = dt.date.today().isoformat()
    werte, fehler = {}, []
    reihen = {}
    for wid, name, sym, gruppe, dez, einheit in WERTE:
        pts = chart(sym, '10y')
        time.sleep(0.4)
        if not pts or len(pts) < 2:
            fehler.append(name)
            continue
        reihen[wid] = pts
        alt = os.path.join(HIST, wid + '.json')
        schreibe(alt, {'id': wid, 'name': name, 'symbol': sym, 'quelle': 'Tagesschlusskurse, Yahoo Finance',
                       'dezimalen': dez, 'einheit': einheit, 'stand': pts[-1][0],
                       'punkte': [[d, rund(c, dez)] for d, c in pts]})
        (d1, c1), (d0, c0) = pts[-1], pts[-2]
        werte[wid] = {'name': name, 'gruppe': gruppe, 'dezimalen': dez, 'einheit': einheit,
                      'wert': rund(c1, dez), 'vortag': rund(c0, dez), 'datum': d1,
                      'aenderung': round((c1 / c0 - 1) * 100, 2),
                      'spark': [rund(c, dez) for _, c in pts[-23:]]}
    # Gold in Euro aus Gold (USD) und EUR/USD
    if 'Gold_USD' in reihen and 'EUR_USD' in reihen:
        fx = dict(reihen['EUR_USD'])
        pts = [(d, c / fx[d]) for d, c in reihen['Gold_USD'] if d in fx and fx[d] > 0]
        if len(pts) > 1:
            schreibe(os.path.join(HIST, 'Gold_EUR.json'), {'id': 'Gold_EUR', 'name': 'Gold (EUR)', 'symbol': 'GC=F / EURUSD=X',
                     'quelle': 'Gold-Future in USD umgerechnet mit EUR/USD, Yahoo Finance', 'dezimalen': 2, 'einheit': '€',
                     'stand': pts[-1][0], 'punkte': [[d, round(c, 2)] for d, c in pts]})
            (d1, c1), (d0, c0) = pts[-1], pts[-2]
            werte['Gold_EUR'] = {'name': 'Gold (EUR)', 'gruppe': 'Rohstoffe', 'dezimalen': 2, 'einheit': '€',
                                 'wert': round(c1, 2), 'vortag': round(c0, 2), 'datum': d1,
                                 'aenderung': round((c1 / c0 - 1) * 100, 2), 'spark': [round(c, 2) for _, c in pts[-23:]]}

    # Tops und Flops aus den Indexmitgliedern
    cfg = json.load(open(os.path.join(ROOT, 'tools', 'indizes.json'), encoding='utf-8'))
    cache, topflop = {}, []
    for ix in cfg.get('indizes', []):
        zeilen = []
        for sym, nm in ix['werte'].items():
            if sym not in cache:
                cache[sym] = chart(sym, '5d')
                time.sleep(0.25)
            pts = cache[sym]
            if not pts or len(pts) < 2:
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
                        'mitglieder': len(ix['werte']),
                        'steigend': sum(1 for z in zeilen if z['aenderung'] > 0),
                        'fallend': sum(1 for z in zeilen if z['aenderung'] < 0),
                        'tops': zeilen[:n], 'flops': list(reversed(zeilen[-n:]))})

    if not werte:
        print('Keine Kurse erhalten, nichts geschrieben.', file=sys.stderr)
        sys.exit(1)
    jetzt = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    schreibe(os.path.join(DATA, 'markt.json'), {
        'stand': jetzt, 'quelle': 'Yahoo Finance, Tagesschlusskurse; Tops/Flops berechnet aus den Indexmitgliedern (Liste Stand ' + cfg.get('stand', '') + ')',
        'gruppen': [{'name': g, 'werte': [w[0] for w in WERTE if w[3] == g and w[0] in werte] + (['Gold_EUR'] if g == 'Rohstoffe' and 'Gold_EUR' in werte else [])} for g in GRUPPEN],
        'werte': werte, 'topflop': topflop, 'fehlend': fehler})
    print(f'{len(werte)} Werte, {len(topflop)} Tops/Flops-Listen, fehlend: {fehler}')


if __name__ == '__main__':
    main()
