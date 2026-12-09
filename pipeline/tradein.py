"""Trade-in for the Lower North Summary page, Analysis tab (Nami 9 Dec 2026).

Source: HQ exports "Trade_In_Shops_<yyyy-mm-dd>.csv" (Rank, Shop Code, Shop, Region, Area, Shop Type, Handset, Trade-in, Rate %,
Runrate Trade-in, Avg Discount / Trade-in Unit) and "Trade_In_Sales_<yyyy-mm-dd>.csv" (Rank, Sale Name, Sales ID, Emp Type, Shop,
Handset, Trade-in, Rate %, Runrate Trade-in, % of Trade-in), every shop / salesperson nationwide, dropped into the sales Drive inbox
(drive_sync kind 'tradein' -> update.py --tradein -> merge_file). Neither file names its month: the date in the name is the export day;
a file whose Runrate equals Trade-in is a finished month (the month before the export), otherwise it is the export month and
Runrate = Trade-in / days x days in month gives the days of data.

state/ln_tradein.json = {"meta": {shop code: [name, region, area, type]},
                         "months": {"YYYY-MM": {"day": days of data or null (whole month), "shops": {code: [handset, trade-in, avg discount]},
                                                 "staff": [[emp, role, shop code or name, handset, trade-in]], "files": {...}}}}
No staff names are kept (the page has them from the HR roster). A newer file of the same kind and month replaces the old one."""
import calendar, datetime, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'ln_tradein.json')
LN = 'UPC - Lower North'

def is_tradein(name):
    n = os.path.basename(name).lower()
    return bool(re.search(r'trade[ _-]?in', n)) and n.endswith(('.csv', '.xlsx'))

_key = lambda s: re.sub(r'[^0-9a-z(]', '', re.sub(r'^(true\s*(move\s*)?shop|kiosk)\s+', '', str(s).lower()))

def _read(fp):
    import pandas as pd
    d = pd.read_csv(fp, dtype=str, encoding='utf-8-sig') if fp.lower().endswith('.csv') else pd.read_excel(fp, dtype=str)
    d.columns = [str(c).strip() for c in d.columns]
    return d

def _n(v):
    try: return float(str(v).replace(',', '').replace('%', '').strip())
    except (TypeError, ValueError): return 0.0

def month_of(d, name):
    """(month, days of data or None) from the export date in the name and Runrate vs Trade-in"""
    m = re.search(r'(20\d{2})-(\d{2})-(\d{2})', os.path.basename(name))
    ex = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3))) if m else datetime.date.today()
    t, r = d['Trade-in'].map(_n), d['Runrate Trade-in'].map(_n)
    k = t > 0
    ratio = (r[k] / t[k]).median() if k.any() else 1.0
    if abs(ratio - 1) < 0.02:  # whole month: the month before the export
        p = ex.replace(day=1) - datetime.timedelta(days=1)
        return f'{p:%Y-%m}', None
    dim = calendar.monthrange(ex.year, ex.month)[1]
    return f'{ex:%Y-%m}', max(1, min(dim, round(dim / ratio)))

def merge_file(fp, name=None):
    name = name or fp
    d = _read(fp)
    shops = 'Shop Code' in d.columns
    if not shops and 'Sales ID' not in d.columns: raise ValueError('Trade-in file needs Shop Code or Sales ID: ' + os.path.basename(name))
    month, day = month_of(d, name)
    st = json.load(open(FP, encoding='utf-8')) if os.path.exists(FP) else {'meta': {}, 'months': {}}
    o = st['months'].setdefault(month, {'day': day, 'shops': {}, 'staff': [], 'files': {}})
    if o.get('day') != day and (day is None or (o.get('day') or 99) < day or not o.get('shops' if shops else 'staff')): o['day'] = day
    if shops:
        o['shops'] = {}
        for r in d.itertuples(index=False):
            r = dict(zip(d.columns, r)); c = str(r['Shop Code']).strip()
            if not c or c == 'nan': continue
            st['meta'][c] = [str(r.get('Shop', '')).strip(), str(r.get('Region', '')).strip(), str(r.get('Area', '')).strip(), str(r.get('Shop Type', '')).strip()]
            o['shops'][c] = [_n(r['Handset']), _n(r['Trade-in']), (lambda v: 0 if v != v else round(v))(_n(r.get('Avg Discount / Trade-in Unit')))]
    else:
        code = {_key(v[0]): c for c, v in st['meta'].items()}
        o['staff'] = []
        for r in d.itertuples(index=False):
            r = dict(zip(d.columns, r)); e = str(r['Sales ID']).strip()
            if not e or e == 'nan': continue
            sh = str(r.get('Shop', '')).strip()
            o['staff'].append([e, str(r.get('Emp Type', '')).strip(), code.get(_key(sh), sh), _n(r['Handset']), _n(r['Trade-in'])])
    o['files']['shops' if shops else 'staff'] = os.path.basename(name)
    o['at'] = datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
    os.makedirs(os.path.dirname(FP), exist_ok=True)
    json.dump(st, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    ln = [c for c, v in st['meta'].items() if v[2] == LN]
    if shops: h, t = sum(o['shops'].get(c, [0, 0])[0] for c in ln), sum(o['shops'].get(c, [0, 0])[1] for c in ln)
    else: h, t = sum(r[3] for r in o['staff'] if r[2] in ln), sum(r[4] for r in o['staff'] if r[2] in ln)
    print(f'trade-in: {"shops" if shops else "staff"} {month} ({"whole month" if day is None else f"{day} days"}) · {len(o["shops"] if shops else o["staff"])} rows · LN {t:.0f}/{h:.0f}')
    return month

def _role(r):
    r = re.sub(r'_OS$', '', r or '')
    return 'RR_Multi' if r == 'RR_Sales' else r

def for_page(shops):
    """state -> page data: {"months": {m: {day, shops: {code: [h, t, disc]} (LN), type: {scope|type: [h, t]}, area: {scope: [h, t]},
    staff: [[emp, role, code, h, t]] (LN shops), role: {scope|role or scope|type|role: [h, t, people]}, stype: {code: type}}}}; scopes: LN, UPC I, UPC, WW.
    Shop names unknown to the HQ shop file are matched to the page's shops by name."""
    if not os.path.exists(FP): return None
    st = json.load(open(FP, encoding='utf-8')); meta = st.get('meta', {})
    page = {_key(s['name']): s['c'] for s in shops}
    scopes = lambda c: ['WW'] + ([] if c not in meta else (['UPC'] if meta[c][1].startswith('UPC') else []) + (['UPC I'] if meta[c][1] == 'UPC I' else []) + (['LN'] if meta[c][2] == LN else []))
    out = {'months': {}}
    for m, x in sorted(st.get('months', {}).items()):
        o = out['months'][m] = {'day': x.get('day'), 'files': x.get('files', {}), 'shops': {}, 'type': {}, 'area': {}, 'staff': [], 'role': {}}
        add = lambda d, k, h, t, n=0: d.__setitem__(k, [a + b for a, b in zip(d.get(k, [0, 0, 0]), [h, t, n])])
        for c, (h, t, disc) in x.get('shops', {}).items():
            for sc in scopes(c):
                add(o['area'], sc, h, t); add(o['type'], f'{sc}|{meta[c][3]}', h, t)
            if c in meta and meta[c][2] == LN: o['shops'][c] = [h, t, disc]
        for e, rl, sh, h, t in x.get('staff', []):
            c = sh if sh in meta else page.get(_key(sh), sh)
            for sc in scopes(c):
                add(o['role'], f'{sc}|{_role(rl)}', h, t, 1)
                if c in meta: add(o['role'], f'{sc}|{meta[c][3]}|{_role(rl)}', h, t, 1)
            if (c in meta and meta[c][2] == LN) or c in page.values(): o['staff'].append([e, _role(rl), c, h, t])
        o['stype'] = {c: meta[c][3] for c in o['shops']}
        for d in (o['type'], o['area']):
            for k in d: d[k] = d[k][:2]
    return out

if __name__ == '__main__':
    import sys
    for f in sys.argv[1:]: merge_file(f)
