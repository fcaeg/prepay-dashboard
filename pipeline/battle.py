"""War Room main battles for the Lower North page (Nami 5 Dec 2026) -> state/ln_battle.json, shown in the War Room tab (/ln/).

  Postpay  ranking from HQ's sheet "POSTPAID 101 By Shop (การตอบกลับ)" tab "8 DAY": area table, sorted by %ACH WEEK (ACTUAL Week / TARGET WEEK).
  TOL      ranking from "Register True Online By Shop (การตอบกลับ)" tab "Dashbroad 8day Ranking": area table, sorted by RANK Battle
           (%Actual of the battle days, Actual Battle / TARGET Battle).
  Movement each area's rank after every day of the period, from the sheet's daily columns: cumulative actual / (TARGET / DAY x days).
           Period = the days whose sum is the sheet's ACTUAL Week (Postpay) / Actual Battle (TOL), found from the daily columns.
  Remark   what moved the rank, from the same file's form responses ("การตอบแบบฟอร์ม 1", all areas): per area and day the sales logged
           as closed / not closed, the main reason for not closing and the shop that logged the most closed sales.
Read in pipeline/forms.py (every 30 minutes, same service account and CSV export as the form responses). The tabs are found by gid
(state/ln_forms.json keys post.rank_gid / tol.rank_gid, defaults below); edit there when HQ starts a new sheet.

  iPhone   Game Plan Battle: iPhone units (any model) per area of the whole WW (all WW shops of shop_master.csv) from the daily_sales
           files (add_sales, called from update.py) -> state/war_iphone_<YYYY-MM>.csv.gz (day, area, q). Targets per area per day,
           period and rules in state/ln_battle_iphone.json (Nami's image, 5-7 Dec 2026: WW > 650 units/day, an area over its target
           gets a 100-baht voucher per unit over the target).
"""
import datetime, json, os, re
from collections import Counter, defaultdict
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ST = os.path.join(HERE, 'state')
RANK_GID = {'post': 457438411, 'tol': 885407646}
FMT = '%m/%d/%Y %I:%M:%S %p'
IPHONE_CFG = {'title': 'Game Plan Battle iPhone', 'start': '2026-12-05', 'end': '2026-12-07', 'ww_min': 650, 'voucher': 100,
              'rule': 'นับ iPhone ทุกรุ่น · เงื่อนไข 1) iPhone ทั้ง WW ต้องขายมากกว่า 650 เครื่อง/วัน 2) ถ้า WW ผ่าน Area ที่ขายเกินเป้ารับ Voucher 100 บาทต่อเครื่องที่เกินเป้า',
              'targets': {'BMA I (North West)': 88, 'BMA II (South West)': 61, 'BMA III (North East)': 74, 'BMA IV (South East)': 78, 'BMA V (Central)': 68,
                          'Central': 24, 'Central Northeast': 16, 'East': 51, 'Lower North': 12, 'Lower Northeast': 29, 'Lower South': 16,
                          'Upper North': 33, 'Upper Northeast': 29, 'Upper South': 39, 'West': 33}}

def _p(n): return os.path.join(ST, n)
def akey(a):
    """'UPC - Lower North' / 'Lower North' / 'BMA I - North West' / 'BMA I (North West)' -> one key"""
    a = re.sub(r'^UPC\s*-\s*', '', str(a).strip(), flags=re.I)
    return re.sub(r'[^0-9A-Z]+', '', a.upper())
def _num(v):
    s = str(v).replace(',', '').replace('%', '').strip()
    try: return float(s)
    except ValueError: return None
def _h(v): return re.sub(r'\s+', ' ', str(v)).strip().upper()

# ---------- ranking tabs
def parse_rank(rows):
    """area table of the '8 DAY' / 'Dashbroad 8day Ranking' tab -> {areas: [...], days: [day numbers], ...}"""
    hi = next(i for i, r in enumerate(rows) if len(r) > 5 and _h(r[0]) == 'RANK' and _h(r[1]) == 'AREA')
    h = [_h(x) for x in rows[hi]]
    def col(pref, start=0):
        return next((j for j in range(start, len(h)) if h[j].startswith(pref)), None)
    i_tpd, i_tw = col('TARGET / DAY'), col('TARGET WEEK') or col('TARGET  WEEK')
    i_ach = col('%ACH TO'); i_aw = col('ACTUAL WEEK'); i_paw = col('%ACH WEEK'); i_tb = col('TARGET BATTLE')
    i_ab = col('ACTUAL BATTLE', i_tb or 0); i_pb = col('%ACTUAL', i_ab or 0); i_rb = col('RANK BATTLE', i_tb or 0); i_rw = col('RANK WEEK')
    dcols = []
    for j in range((i_tw or i_tpd) + 1, i_ach):
        m = re.search(r'(\d+)$', h[j])
        if m: dcols.append((j, int(m.group(1))))
    first = next(k for k, (_, d) in enumerate(dcols) if d == 1)   # columns before day 1 belong to the previous period
    dcols = dcols[first:]
    g = lambda r, j: (r[j] if j is not None and j < len(r) else '')
    areas = []; r0 = r1 = None
    for ri, r in enumerate(rows[hi + 1:], hi + 2):   # ri = sheet row number (1-based)
        if len(r) < 6 or _h(r[5]) in ('', 'TOTAL'):
            if len(r) > 5 and _h(r[5]) == 'TOTAL': break
            continue
        r0 = r0 or ri; r1 = ri
        areas.append({'area': str(r[5]).strip(), 'tpd': _num(g(r, i_tpd)) or 0, 'tw': _num(g(r, i_tw)), 'v': [_num(g(r, j)) or 0 for j, _ in dcols],
                      'aw': _num(g(r, i_aw)), 'paw': _num(g(r, i_paw)), 'rw': _num(g(r, i_rw)), 'tb': _num(g(r, i_tb)), 'ab': _num(g(r, i_ab)),
                      'pb': _num(g(r, i_pb)), 'rb': _num(g(r, i_rb)), 'at': _num(g(r, i_ach))})
    # for the page's live refresh (gviz CSV of rows r0..r1 only, so every column holds one type): where each value is
    live = {'r0': r0, 'r1': r1, 'c': {'area': 5, 'tpd': i_tpd, 'tw': i_tw, 'aw': i_aw, 'paw': i_paw, 'rw': i_rw, 'tb': i_tb, 'ab': i_ab, 'pb': i_pb, 'rb': i_rb, 'ach': i_ach},
            'd': [[j, d] for j, d in dcols]}
    return {'areas': areas, 'days': [d for _, d in dcols], 'live': live}

def _window(areas, n, key, length=None):
    """(start, end) indexes of the days whose sum per area is the sheet's total `key` (ACTUAL Week / Actual Battle)"""
    tot = [sum(a['v'][i] for a in areas) for i in range(n)]
    last = max([i for i in range(n) if tot[i]] or [0])
    best, bs = -1, (0, last)
    for e in range(last, -1, -1):
        for s in range(e, -1, -1):
            if length and e - s + 1 != length: continue
            ok = sum(1 for a in areas if a.get(key) is not None and abs(sum(a['v'][s:e + 1]) - a[key]) <= max(1, abs(a[key]) * .001))
            if ok > best: best, bs = ok, (s, e)
        if not length and best > 0: break   # week: ends on the last day with sales
    return bs

def movement(t, kind):
    areas, days = t['areas'], t['days']; n = len(days)
    if kind == 'post':
        s, e = _window(areas, n, 'aw')
        for a in areas: a['ach'] = a['paw'] / 100 if a['paw'] is not None else None
        order = sorted(areas, key=lambda a: (-(a['ach'] or 0), a['rw'] or 99))
        for a in areas: a['td'] = a['tpd']
    else:
        L = None
        tpd = [a for a in areas if a['tpd'] and a['tb']]
        if tpd: L = Counter(round(a['tb'] / a['tpd']) for a in tpd).most_common(1)[0][0]
        s, e = _window(areas, n, 'ab', L)
        for a in areas: a['ach'] = a['pb'] / 100 if a['pb'] is not None else None
        order = sorted(areas, key=lambda a: (a['rb'] if a['rb'] else 99, -(a['ach'] or 0)))
        for a in areas: a['td'] = a['tb'] / (e - s + 1) if a['tb'] else a['tpd']   # the battle target can differ from TARGET / DAY x days
    ranks = []
    for d in range(s, e + 1):
        cum = {a['area']: (sum(a['v'][s:d + 1]) / (a['td'] * (d - s + 1)) if a['td'] else 0) for a in areas}
        o = sorted(areas, key=lambda a: -cum[a['area']])
        if d == e:   # the last day is the sheet's own ranking (its Actual can differ a little from the daily columns)
            o = order; cum = {a['area']: a['ach'] if a['ach'] is not None else cum[a['area']] for a in areas}
        ranks.append({a['area']: (i + 1, round(cum[a['area']], 4), a['v'][d]) for i, a in enumerate(o)})
    out = []
    for i, a in enumerate(order):
        out.append({'area': a['area'], 'rank': i + 1, 'tpd': round(a['td'], 1), 'target': (a['tw'] if kind == 'post' else a['tb']),
                    'actual': (a['aw'] if kind == 'post' else a['ab']), 'ach': a['ach'],
                    'mv': [[r[a['area']][0], r[a['area']][1], r[a['area']][2]] for r in ranks]})
    return {'days': days[s:e + 1], 'rows': out, 'live': {**t.get('live', {}), 'ws': days[s], 'we': days[e], 'L': e - s + 1}}

# ---------- today's rank per update round (Nami 5 Dec 2026: today's movement follows the update rounds)
def _bkk(): return datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
def today_ranks(t, b, kind):
    """{area: rank} of today: Postpay = week %ACH (the ranking itself); TOL = Rank Battle while today is a battle day, else today's %ACH TO DAY"""
    d = _bkk().day; L = b['live']
    if kind == 'post' or L['ws'] <= d <= L['we']: return {r['area']: r['rank'] for r in b['rows']}
    # TOL after the battle days: cumulative from the battle's first day to today vs the battle target per day (same as the page)
    ix = {dd: i for i, dd in enumerate(t['days'])}
    def cum(a):
        td = a['tb'] / L['L'] if a['tb'] and L['L'] else a['tpd']
        s = sum(a['v'][ix[x]] for x in range(L['ws'], d + 1) if x in ix)
        return s / (td * (d - L['ws'] + 1)) if td else 0
    o = sorted(t['areas'], key=lambda a: (-cum(a), a['rb'] or 99))
    return {a['area']: i + 1 for i, a in enumerate(o)}
def _snap(old, rk):
    """{date, r: [[HH:MM, {area: rank}], ...]}: one entry per round whose ranks changed, today only"""
    n = _bkk(); day = n.strftime('%Y-%m-%d')
    sn = old if old and old.get('date') == day and old.get('v') == 2 else {'date': day, 'r': [], 'v': 2}   # v2: TOL rule after the battle days (5 Dec 2026)
    if not sn['r'] or sn['r'][-1][1] != rk: sn['r'].append([n.strftime('%H:%M'), rk])
    return sn

# ---------- remarks from the form responses
def remarks(rows, kind):
    """form rows (all areas) -> {areakey: {day: [closed, lost, top reason, reason count, top shop, its closed]}}"""
    if not rows: return {}
    import forms
    head = [str(x).strip() for x in rows[0]]
    icomp = head.index('Register Complete') if 'Register Complete' in head else 17
    agg = defaultdict(lambda: {'c': 0, 'l': 0, 'r': Counter(), 's': Counter(), 'ph': set()})
    for r in rows[1:]:
        ts = forms._ts(forms._g(r, 0))
        if not ts: continue
        a = akey(forms._g(r, 1)); day = int(ts[8:10]); o = agg[(a, ts[:7], day)]
        res = forms._g(r, 5); comp = forms._g(r, icomp)
        closed = comp == '1' or (comp == '' and res.startswith('ปิดการขายได้'))
        if closed:
            ph = forms._g(r, 6).replace('-', '').replace(' ', '')
            if ph and ph in o['ph']: continue
            o['ph'].add(ph); o['c'] += 1
            shop = re.sub(r'^\d+\s*', '', forms._g(r, 2)).replace('True Shop ', '').strip()
            if shop: o['s'][shop] += 1
        else:
            o['l'] += 1
            why = re.sub(r'\s+', ' ', forms._g(r, 10 if kind == 'post' else 9)).strip()
            if why: o['r'][why[:60]] += 1
    month = max(k[1] for k in agg) if agg else ''
    out = defaultdict(dict)
    for (a, m, d), o in agg.items():
        if m != month: continue
        r = o['r'].most_common(1); s = o['s'].most_common(1)
        out[a][d] = [o['c'], o['l'], r[0][0] if r else '', r[0][1] if r else 0, s[0][0] if s else '', s[0][1] if s else 0]
    return dict(out)

def update(s, c, form_rows):
    """called from forms.py with its session, config and the fetched form rows {'post': rows, 'tol': rows}; True when ln_battle.json changed"""
    from forms import fetch_any
    fp = _p('ln_battle.json'); old = json.load(open(fp, encoding='utf-8')) if os.path.exists(fp) else {}
    out = {k: v for k, v in old.items() if k in ('post', 'tol')}
    for k in ('post', 'tol'):
        try:
            rows = fetch_any(s, c[k]['id'], c[k].get('rank_gid', RANK_GID[k]))
            t = parse_rank(rows); b = movement(t, k)
            b['snap'] = _snap(old.get(k, {}).get('snap'), today_ranks(t, b, k))
            rm = remarks(form_rows.get(k), k)
            for r in b['rows']: r['rm'] = {str(d): v for d, v in rm.get(akey(r['area']), {}).items() if d in b['days']}
            b['name'] = c[k].get('name', ''); b['live'].update(id=c[k]['id'], gid=c[k].get('rank_gid', RANK_GID[k]), fgid=c[k]['gid']); out[k] = b
            print(f"battle {k}: {len(b['rows'])} areas · days {b['days'][:1]}..{b['days'][-1:]} · #1 {b['rows'][0]['area'] if b['rows'] else '-'}")
        except Exception as e: print(f'battle {k}: WARNING', repr(e)[:300])
    if out == {k: v for k, v in old.items() if k in ('post', 'tol')}: return False
    out['asof'] = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m-%d %H:%M'); out['month'] = out['asof'][:7]
    json.dump(out, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    return True

# ---------- iPhone (daily_sales, whole WW)
def is_iphone(desc):
    p = [x.strip().upper() for x in str(desc).split(',')]
    # TSM writes iPhones as 'H/S,IPH 18PROMAX,512GB,...' (and older files 'H/S,APPLE,IPHONE ...')
    return 'FOC' not in p and p[0] == 'H/S' and any(re.match(r'(APPLE\s+)?IPH(ONE)?\b', x) for x in p[1:3])

def _areas():
    m = pd.read_csv(_p('shop_master.csv'), dtype=str).fillna('')
    m = m[m.WW_FLAG.str.strip() == 'WW']
    return dict(zip(m.SHOP_CODE.str.strip(), m.AREA.str.strip()))

def add_sales(raw):
    """daily_sales file -> war_iphone_<month>.csv.gz (day, area, q) for the file's main days (>= 100 rows), newer file wins (meta war_iphone_asof)"""
    if 'DESCRIPTION' not in raw: return
    bd = pd.to_datetime(raw.BILL_DATE, format=FMT, errors='coerce'); day = bd.dt.strftime('%Y-%m-%d')
    cnt = day.value_counts(); main = {d for d, x in cnt.items() if x >= 100}
    mfp = _p('meta.json'); meta = json.load(open(mfp)) if os.path.exists(mfp) else {}; asof = meta.get('war_iphone_asof', {})
    f_asof = {d: bd[day == d].max().strftime('%Y-%m-%d %H:%M:%S') for d in main}
    replace = {d for d in main if f_asof[d] >= asof.get(d, '')}
    if not replace: return
    ar = _areas(); shop = raw.SHOP_CODE.astype(str).str.strip()
    v = raw[day.isin(replace) & shop.isin(ar) & raw.DESCRIPTION.map(is_iphone)].copy()
    v['day'] = day[v.index]; v['area'] = shop[v.index].map(ar); v['q'] = pd.to_numeric(v.QTY, errors='coerce').fillna(0)
    agg = v.groupby(['day', 'area'], as_index=False).q.sum()
    for m in sorted({d[:7] for d in replace}):
        fp = _p(f'war_iphone_{m}.csv.gz'); days = {d for d in replace if d[:7] == m}
        old = pd.read_csv(fp, dtype={'day': str, 'area': str}) if os.path.exists(fp) else None
        part = agg[agg.day.isin(days)]
        out = pd.concat([old[~old.day.isin(days)], part]) if old is not None else part
        out.sort_values(['day', 'area']).to_csv(fp, index=False, compression='gzip')
    meta = json.load(open(mfp)) if os.path.exists(mfp) else {}
    meta['war_iphone_asof'] = {**meta.get('war_iphone_asof', {}), **{d: f_asof[d] for d in replace}}
    json.dump(meta, open(mfp, 'w'), indent=1)
    print(f'battle: iPhone WW days {sorted(replace)} · {int(v.q.sum())} units')

def iphone():
    """the iPhone battle for the page: cfg + per area per day units of the battle period"""
    fp = _p('ln_battle_iphone.json')
    if not os.path.exists(fp): json.dump(IPHONE_CFG, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    cfg = json.load(open(fp, encoding='utf-8'))
    d0, d1 = cfg['start'], cfg['end']; months = sorted({d0[:7], d1[:7]}); parts = []
    for m in months:
        f = _p(f'war_iphone_{m}.csv.gz')
        if os.path.exists(f): parts.append(pd.read_csv(f, dtype={'day': str, 'area': str}))
    act = {}
    if parts:
        x = pd.concat(parts); x = x[(x.day >= d0[:7] + '-01') & (x.day <= d1)]  # from the 1st of the month: the page shows MTD (Nami 12 Dec 2026)
        for r in x.itertuples(): act.setdefault(r.area, {})[r.day] = act.get(r.area, {}).get(r.day, 0) + int(r.q)
    meta = json.load(open(_p('meta.json'))) if os.path.exists(_p('meta.json')) else {}
    asof = max([v for d, v in meta.get('war_iphone_asof', {}).items() if d0 <= d <= d1] or [''])
    return {**cfg, 'act': act, 'asof': asof[:16]}

# ---------- Game Plan by model (Nami 10 Dec 2026): one Device model's units per WW shop per day from the daily_sales files, stock per
# shop from the stock file, ranked per area against HQ's per-area targets per day (Nami's image "A08 4/64": Target / Actual / %Ach /
# Diff / Stock / Store No Sale). Config + targets in state/ln_gameplan.json; a new plan = a new entry there (key, models, from, to, targets).
GP_CFG = [{'key': 'a08', 'title': 'Game Plan A08 4/64', 'models': ['GALAXY A08 4G 4/64GB'], 'desc': r'\bA08\b.*\b4/64\b',
           'from': '2026-12-10', 'to': '2026-12-13',
           'targets': {'BMA I (North West)': 19, 'Lower South': 6, 'Upper Northeast': 14, 'Upper South': 8, 'BMA II (South West)': 13,
                       'East': 10, 'Lower North': 5, 'Lower Northeast': 15, 'BMA IV (South East)': 14, 'BMA V (Central)': 15,
                       'Central Northeast': 10, 'BMA III (North East)': 14, 'Central': 7, 'Upper North': 10, 'West': 9}}]

def _gp_cfg():
    fp = _p('ln_gameplan.json')
    if not os.path.exists(fp): json.dump(GP_CFG, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    return json.load(open(fp, encoding='utf-8'))

def _gp_match(g):
    """(product code, description) -> bool for one plan: the codes of its models in perf_items, else the description pattern"""
    codes = set()
    fi = _p('perf_items.csv')
    if os.path.exists(fi):
        it = pd.read_csv(fi, dtype=str).fillna('')
        codes = set(it[it.model.str.strip().str.upper().isin([m.upper() for m in g.get('models', [])])].code.str.strip())
    rx = re.compile(g.get('desc') or r'$^', re.I)
    return lambda c, d: str(c).strip() in codes or (str(d).upper().startswith('H/S') and 'FOC' not in str(d).upper() and bool(rx.search(str(d))))

def gp_add_sales(raw):
    """daily_sales file -> state/gp_<key>.csv.gz (day, shop, q) for every WW shop, the plan's days found in the file (>= 100 rows)"""
    if 'DESCRIPTION' not in raw or 'PRODUCT_CODE' not in raw: return
    bd = pd.to_datetime(raw.BILL_DATE, format=FMT, errors='coerce'); day = bd.dt.strftime('%Y-%m-%d')
    cnt = day.value_counts(); main = {d for d, x in cnt.items() if x >= 100}
    ar = _areas(); shop = raw.SHOP_CODE.astype(str).str.strip()
    for g in _gp_cfg():
        days = {d for d in main if g['from'] <= d <= g['to']}
        if not days: continue
        f = _gp_match(g)
        ok = [f(c, d) for c, d in zip(raw.PRODUCT_CODE, raw.DESCRIPTION)]
        v = raw[pd.Series(ok, index=raw.index) & day.isin(days) & shop.isin(ar)].copy()
        v['day'] = day[v.index]; v['shop'] = shop[v.index]; v['q'] = pd.to_numeric(v.QTY, errors='coerce').fillna(0)
        agg = v.groupby(['day', 'shop'], as_index=False).q.sum()
        fp = _p(f"gp_{g['key']}.csv.gz")
        old = pd.read_csv(fp, dtype={'day': str, 'shop': str}) if os.path.exists(fp) else None
        out = pd.concat([old[~old.day.isin(days)], agg]) if old is not None else agg
        out.sort_values(['day', 'shop']).to_csv(fp, index=False, compression='gzip')
        mfp = _p('meta.json'); meta = json.load(open(mfp)) if os.path.exists(mfp) else {}
        a = meta.get('gp_asof', {}); a[g['key']] = max(a.get(g['key'], ''), bd[day.isin(days)].max().strftime('%Y-%m-%d %H:%M'))
        meta['gp_asof'] = a; json.dump(meta, open(mfp, 'w'), indent=1)
        print(f"battle: game plan {g['key']} days {sorted(days)} · {int(agg.q.sum())} units")

def gp_set_stock(st, asof=None):
    """stock file -> state/gp_<key>_stock.csv (shop, qty) for every WW shop while the plan runs (or starts within 7 days)"""
    pn = 'PRODUCT_NAME' if 'PRODUCT_NAME' in st else 'DESCRIPTION'
    if pn not in st or 'PRODUCT_CODE' not in st: return
    ar = _areas(); today = _bkk().strftime('%Y-%m-%d'); soon = (_bkk() + datetime.timedelta(days=7)).strftime('%Y-%m-%d')
    for g in _gp_cfg():
        if not (g['from'] <= soon and today <= g['to']): continue
        f = _gp_match(g); k = st[[f(c, d) for c, d in zip(st.PRODUCT_CODE, st[pn])]].copy()
        k['shop'] = k.SHOP_CODE.astype(str).str.strip(); k = k[k.shop.isin(ar)]
        k['qty'] = pd.to_numeric(k.AMOUNT, errors='coerce').fillna(1) if 'AMOUNT' in k else 1
        out = k.groupby('shop', as_index=False).qty.sum(); out['asof'] = asof or ''
        out.to_csv(_p(f"gp_{g['key']}_stock.csv"), index=False)
        print(f"battle: game plan {g['key']} stock {int(out.qty.sum())} units in {len(out)} shops")

def gameplans():
    """per plan for the page: cfg + per area {day: units}, stock, shops (WW shops with Device sales this month), shops with no sale per day"""
    ar = _areas(); out = []
    meta = json.load(open(_p('meta.json'))) if os.path.exists(_p('meta.json')) else {}
    for g in _gp_cfg():
        fp, sp = _p(f"gp_{g['key']}.csv.gz"), _p(f"gp_{g['key']}_stock.csv")
        x = pd.read_csv(fp, dtype={'day': str, 'shop': str}) if os.path.exists(fp) else pd.DataFrame(columns=['day', 'shop', 'q'])
        s = pd.read_csv(sp, dtype={'shop': str}) if os.path.exists(sp) else pd.DataFrame(columns=['shop', 'qty', 'asof'])
        live = set()   # shops that sell Device this month (HQ counts stores like this, not every shop of the master)
        nf = _p(f"nat_dev_{g['from'][:7]}.csv.gz")
        if os.path.exists(nf): live = set(pd.read_csv(nf, dtype={'shop': str}, usecols=['shop']).shop.str.strip())
        live |= set(x.shop) | set(s.shop)
        A = {}
        for sh, a in ar.items():
            if sh not in live: continue
            o = A.setdefault(a, {'act': {}, 'stock': 0, 'shops': 0, 'sold': {}}); o['shops'] += 1
        for r in x.itertuples():
            a = ar.get(r.shop)
            if a is None or a not in A: continue
            A[a]['act'][r.day] = A[a]['act'].get(r.day, 0) + int(r.q)
            if r.q > 0: A[a]['sold'][r.day] = A[a]['sold'].get(r.day, 0) + 1
        for r in s.itertuples():
            a = ar.get(r.shop)
            if a in A: A[a]['stock'] += int(r.qty)
        sx = x[x.q > 0]   # shops with at least one unit from the first day to each day (cumulative Store No Sale)
        for d in sorted(set(sx.day)):
            for sh in set(sx[sx.day <= d].shop):
                a = ar.get(sh)
                if a in A: A[a].setdefault('sold_cum', {})[d] = A[a].get('sold_cum', {}).get(d, 0) + 1
        out.append({**{k: g[k] for k in ('key', 'title', 'from', 'to', 'targets')}, 'areas': A,
                    'asof': meta.get('gp_asof', {}).get(g['key'], ''), 'stock_asof': str(s['asof'].iloc[0]) if len(s) else ''})
    return out
