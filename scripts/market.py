#!/usr/bin/env python3
"""Redraft trade-market snapshot: FantasyCalc + KeepTradeCut (redraft) values.

FantasyPros expert consensus is already in data/nfl.json (from DynastyProcess).
Writes data/market.json with values keyed by TradeMetric player id, plus the date each
source was captured. A source that can't be reached keeps its last saved values.
Runs in the daily GitHub Action.
"""
import json, os, re, sys, datetime, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data', 'market.json')
NFL = json.load(open(os.path.join(ROOT, 'data', 'nfl.json')))
UA = {'User-Agent': 'Mozilla/5.0 (TradeMetric market snapshot)', 'Accept': 'application/json,text/html'}
norm = lambda s: re.sub(r'\s+', ' ', re.sub(r'[^a-z ]', ' ', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b\.?', '', str(s).lower().replace('.', '').replace("'", '').replace('’', '')))).strip()

index = {}
for p in NFL['players']:
    index.setdefault((norm(p[1]), p[2]), p[0])
def pid(name, pos):
    return index.get((norm(name), pos))

def get(url, js=True):
    req = urllib.request.Request(url, headers=UA)
    raw = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'ignore')
    return json.loads(raw) if js else raw

prev = json.load(open(OUT)) if os.path.exists(OUT) else {}
out = {'asOf': datetime.date.today().isoformat(), 'sources': prev.get('sources', {})}
for k in ('fc1', 'fc2', 'ktc1', 'ktc2'):
    out[k] = prev.get(k, {})
today = datetime.date.today().isoformat()

# FantasyCalc redraft values (1-QB and superflex), taken from the site's own /api/market. Their terms allow one refresh
# every 3 hours, and that route is what keeps to it, so this job never asks them directly.
try:
    live = get('https://www.trademetric.app/api/market')
    for key in ('fc1', 'fc2'):
        vals = {}
        for name, pos, v, *_ in live.get(key) or []:
            i = pid(name, pos)
            if i and v: vals[i] = round(float(v), 1)
        if len(vals) > 50:
            out[key] = vals; out['sources']['fantasycalc'] = {'date': str(live.get('updated') or today)[:10], 'players': len(vals)}
        print(key, len(vals), file=sys.stderr)
except Exception as e:
    print('fantasycalc failed', e, file=sys.stderr)

# KeepTradeCut redraft rankings (values embedded in the rankings page)
try:
    html = get('https://keeptradecut.com/fantasy-rankings', js=False)
    print('ktc page', len(html), 'chars; playersArray at', html.find('playersArray'), file=sys.stderr)
    i0 = html.find('[', html.find('playersArray'))
    depth, j = 0, i0
    for j in range(i0, len(html)):  # take the whole bracketed array, nested values included
        ch = html[j]
        if ch == '[': depth += 1
        elif ch == ']':
            depth -= 1
            if depth == 0: break
    arr = json.loads(html[i0:j + 1]) if i0 > 0 else []
    if arr: print('ktc sample keys', list(arr[0].keys())[:25], {k: arr[0].get(k) for k in ('playerName', 'position', 'team')}, file=sys.stderr)
    def val(r, k):
        x = r.get(k)
        return x.get('value') if isinstance(x, dict) else x
    v1, v2 = {}, {}
    for r in arr:
        i = pid(r.get('playerName') or r.get('name'), r.get('position'))
        if not i: continue
        a = val(r, 'oneQBValues') or val(r, 'value'); b = val(r, 'superflexValues')
        if a: v1[i] = a
        if b: v2[i] = b
    if len(v1) > 50:
        out['ktc1'] = v1; out['ktc2'] = v2 or v1; out['sources']['keeptradecut'] = {'date': today, 'players': len(v1)}
    print('ktc', len(v1), len(v2), file=sys.stderr)
except Exception as e:
    print('keeptradecut failed', e, file=sys.stderr)

if NFL.get('ecrDate'):
    out['sources']['fantasypros'] = {'date': NFL['ecrDate'], 'players': len(NFL.get('ecr', {}))}
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print('wrote market.json', {k: v.get('date') for k, v in out['sources'].items()}, file=sys.stderr)
