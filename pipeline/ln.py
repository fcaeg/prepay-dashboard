"""Lower North Sales Dashboard (Device + GIA, near real time) - page: /prepay-dashboard/ln/

Uses the same daily_sales (TSM) files that land in the Drive inbox; the 15-minute GitHub Action rebuilds the page.
Called from update.py (an error here never stops the Prepay update):
  add_sales(raw)  every sales file -> state/ln_dev_<YYYY-MM>.csv.gz: Device LINES (H/S, IPAD, TABLET; FOC not counted)
                  of the Lower North shops, with model / time / salesperson. A file's main days (>= 100 rows) REPLACE that day
                  when the file is newer (meta.json ln_day_asof), like gia.py / perf.py.
  build()         -> out/ln_data.json (ln_page.py inlines it into ln/index.html)
Shops     = Lower North shops of the latest Retail WW Target file (perf.shops(), Lotus's-company shops excluded) - same 11 shops as perf.
Device    = perf.is_device (H/S incl. tablets + iPad). Shop/day/staff totals come from perf_dev_<month> (kept by perf.py, full history);
            model detail and hours come from ln_dev_<month> (from 1 Dec 2026 on).
GIA       = gia.group (Gadget / IOT / Accessory, FOC not counted) from gia_sales_<month> (kept by gia.py).
Prepay    = SIM lines of state/sim_<month> (Payment +1, CreditNote -1, like perf._prepay_actual); target = targets_all.csv (Nami, 2 Dec 2026).
Targets   : Device = perf_targets (DEV revenue / DEVICE units). GIA = Nami's GIA report (gia_targets, sheet LN), else perf_targets (ACC).
            A month without a target file shows no %Ach (the page says the target is pending).
"""
import calendar, datetime, hashlib, json, os
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ST = os.path.join(HERE, 'state'); OUT = os.path.join(HERE, 'out')
FMT = '%m/%d/%Y %I:%M:%S %p'
TYPE = {'matching': 'Matching Shop', 'non_matching': 'Non Matching', 'HALL': 'Dtac Hall', 'COCO': 'Coco'}
TYPE_ORDER = ['Matching Shop', 'Dtac Hall', 'Non Matching', 'Coco']  # Nami, 2 Dec 2026
KEEP = ['key', 'BILL_DATE', 'SHOP_CODE', 'PRODUCT_CODE', 'DESCRIPTION', 'QTY', 'NET_AMOUNT', 'SALE_CODE', 'SALE_NAME']
DEDUP = ['SHOP_CODE', 'ORDER_ID', 'BILL_NO', 'PRODUCT_CODE', 'SERIAL', 'ORDER_STATUS', 'NET_AMOUNT', 'BILL_DATE']

def _p(n): return os.path.join(ST, n)
def _load(n): return pd.read_csv(_p(n), dtype=str, keep_default_na=False, na_values=['']) if os.path.exists(_p(n)) else None
def _meta(): return json.load(open(_p('meta.json'))) if os.path.exists(_p('meta.json')) else {}
def _num(s): return pd.to_numeric(s, errors='coerce').fillna(0)

# ---------- input
def add_sales(raw):
    import perf
    if 'DESCRIPTION' not in raw: return
    sh = perf.shops()
    if not sh: print('ln: no shop list yet'); return
    bd = pd.to_datetime(raw.BILL_DATE, format=FMT, errors='coerce'); day = bd.dt.strftime('%Y-%m-%d')
    cnt = day.value_counts(); main = {d for d, x in cnt.items() if x >= 100}
    m_ = _meta(); asof = m_.get('ln_day_asof', {})
    f_asof = {d: bd[day == d].max().strftime('%Y-%m-%d %H:%M:%S') for d in main}
    replace = {d for d in main if f_asof[d] >= asof.get(d, '')}
    v = raw[raw.SHOP_CODE.astype(str).str.strip().isin(sh) & raw.DESCRIPTION.map(perf.is_device) & day.isin(replace)].copy()
    v['SHOP_CODE'] = v.SHOP_CODE.astype(str).str.strip()
    cols = [c for c in DEDUP if c in v]
    base = v[cols].fillna('').astype(str).agg('|'.join, axis=1) if len(v) else pd.Series(dtype=str)
    v['key'] = (base + '#' + base.groupby(base).cumcount().astype(str)).map(lambda x: hashlib.sha1(x.encode()).hexdigest()[:16]) if len(v) else []
    for c in KEEP:
        if c not in v: v[c] = ''
    v['_d'] = day[v.index]
    for m in sorted({d[:7] for d in replace}):
        name = f'ln_dev_{m}.csv.gz'; old = _load(name); days = {d for d in replace if d[:7] == m}
        part = v[v._d.isin(days)][KEEP]
        if old is not None:
            od = pd.to_datetime(old.BILL_DATE, format=FMT, errors='coerce').dt.strftime('%Y-%m-%d'); old = old[~od.isin(days)]
        out = part if old is None else pd.concat([old, part.astype(str)])
        out.sort_values(['BILL_DATE', 'key']).to_csv(_p(name), index=False, compression='gzip')
    for d in replace: asof[d] = f_asof[d]
    m_ = _meta(); m_['ln_day_asof'] = asof
    json.dump(m_, open(_p('meta.json'), 'w'), indent=1)
    print(f'ln: device lines days {sorted(replace) or "-"} · {len(v)} lines · {int(_num(v.QTY).sum()) if len(v) else 0} units')

# ---------- build
def _targets(month, shops):
    t = _load('perf_targets.csv'); g = _load('gia_targets.csv'); out = {}
    if t is not None:
        x = t[(t.month == month) & t.shop.isin(shops)]
        for r in x.itertuples():
            if r.product == 'Device': out.setdefault(r.shop, {}).update(dn=float(r.n), dq=float(r.q))
            if r.product == 'GIA': out.setdefault(r.shop, {}).update(gn=float(r.n), gq=float(r.q))
            if r.product == 'Postpay': out.setdefault(r.shop, {}).update(pn=float(r.n), pq=float(r.q))
            if r.product == 'True Online': out.setdefault(r.shop, {}).update(oq=float(r.q), on=float(r.q))  # form has no revenue: count only
    pt = _load('targets_all.csv')  # Prepay target (same file as the Prepay dashboard / perf page)
    if pt is not None:
        x = pt[(pt.month == month) & pt.shop.isin(shops)]
        for r in x.itertuples(): out.setdefault(r.shop, {}).update(rn=float(_num(pd.Series([r.target_net]))[0]), rq=float(_num(pd.Series([r.target_units]))[0]))
    if g is not None:  # Nami's own GIA report wins for GIA
        x = g[(g.month == month) & g.shop.isin(shops)]
        for r in x.itertuples(): out.setdefault(r.shop, {}).update(gn=float(r.target_rev or 0), gq=float(r.target_qty or 0))
    return out

def _dev_days(month, shops):
    d = _load(f'perf_dev_{month}.csv.gz')
    if d is None: return pd.DataFrame(columns=['day', 'shop', 'emp', 'q', 'n'])
    d = d[d.shop.isin(shops)].copy(); d['day'] = d.day.str[8:10].astype(int); d['q'] = _num(d.q); d['n'] = _num(d.n); return d

def _prepay(month, shops):
    """Prepay SIM lines (state/sim_<month>, same rule as perf._prepay_actual: Payment +1 / CreditNote -1)"""
    s = _load(f'sim_{month}.csv.gz')
    cols = ['day', 'hour', 'tm', 'shop', 'desc', 'emp', 'ename', 'q', 'n']
    if s is None: return pd.DataFrame(columns=cols)
    s = s[s.SHOP_CODE.isin(shops)].copy(); bd = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce')
    s = s[bd.notna()]; bd = bd[bd.notna()]
    sign = s.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0)
    s = s[sign != 0]; bd = bd[s.index]; sign = sign[s.index]
    return pd.DataFrame({'day': bd.dt.day, 'hour': bd.dt.hour, 'tm': bd.dt.strftime('%H:%M'), 'shop': s.SHOP_CODE, 'desc': s.DESCRIPTION.fillna(''),
                         'emp': s.SALE_CODE.fillna('').astype(str).str.strip(), 'ename': s.SALE_NAME.fillna(''), 'q': sign.astype(float), 'n': sign * _num(s.NET_AMOUNT)}, columns=cols)

def _gia(month, shops):
    import gia
    s = _load(f'gia_sales_{month}.csv.gz')
    if s is None: return pd.DataFrame(columns=['day', 'hour', 'tm', 'shop', 'grp', 'desc', 'emp', 'ename', 'q', 'n', 'code', 'sec'])
    s = s[s.SHOP_CODE.isin(shops)].copy(); bd = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce')
    s = s[bd.notna()]; bd = bd[bd.notna()]
    s['grp'] = s.DESCRIPTION.map(gia.group); s = s[s.grp.notna()]; bd = bd[s.index]
    return pd.DataFrame({'day': bd.dt.day, 'hour': bd.dt.hour, 'tm': bd.dt.strftime('%H:%M'), 'shop': s.SHOP_CODE, 'grp': s.grp, 'desc': s.DESCRIPTION, 'emp': s.SALE_CODE.fillna(''),
                         'ename': s.SALE_NAME.fillna(''), 'q': _num(s.QTY), 'n': _num(s.NET_AMOUNT), 'code': s.PRODUCT_CODE.astype(str).str.strip(),
                         'sec': bd.dt.hour * 3600 + bd.dt.minute * 60 + bd.dt.second})

def _dev_lines(month, shops):
    import perf
    s = _load(f'ln_dev_{month}.csv.gz')
    if s is None or not len(s): return None
    s = s[s.SHOP_CODE.isin(shops)].copy(); bd = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce'); s = s[bd.notna()]; bd = bd[bd.notna()]
    it = _load('perf_items.csv'); im = {r.code: (r.model, r.brand) for r in it.itertuples()} if it is not None else {}
    def label(code, desc):
        if code in im: return im[code]
        p = [x.strip().upper() for x in str(desc).split(',')]
        b = next((perf.BRAND_TOK[t] for t in p[1:4] for t in [t.split(' ')[0]] if t in perf.BRAND_TOK), p[1] if len(p) > 1 else '')
        if p[0] == 'IPAD': b = 'IPAD'
        return (' '.join(p[1:4] if p[0] == 'IPAD' else p[2:5]) or desc, b)
    lab = [label(c, d) for c, d in zip(s.PRODUCT_CODE, s.DESCRIPTION)]
    return pd.DataFrame({'day': bd.dt.day, 'hour': bd.dt.hour, 'tm': bd.dt.strftime('%H:%M'), 'shop': s.SHOP_CODE, 'model': [x[0] for x in lab], 'brand': [x[1] for x in lab],
                         'emp': s.SALE_CODE.fillna(''), 'ename': s.SALE_NAME.fillna(''), 'q': _num(s.QTY), 'n': _num(s.NET_AMOUNT),
                         'sec': bd.dt.hour * 3600 + bd.dt.minute * 60 + bd.dt.second})

def _pm(month):
    y, m = map(int, month.split('-')); return f'{y - (m == 1)}-{12 if m == 1 else m - 1:02d}'

def daily(d, keys):
    if d is None or not len(d): return []
    g = d.groupby(keys)[['q', 'n']].sum()
    return [[*(x.item() if hasattr(x, 'item') else x for x in (k if isinstance(k, tuple) else (k,))), round(float(r.q), 2), round(float(r.n), 2)] for k, r in g.iterrows()]

def _block(month, shops, last, names):
    """one month: targets, Device/GIA per shop x day (+ previous month for MoM), staff, GIA items, models, hours"""
    pm = _pm(month); y, m = map(int, month.split('-'))
    tg = _targets(month, shops)
    dev = _dev_days(month, shops); giad = _gia(month, shops); lines = _dev_lines(month, shops)
    pdev = _dev_days(pm, shops); pgia = _gia(pm, shops); pre = _prepay(month, shops); ppre = _prepay(pm, shops)
    for d in (giad, lines, pre):
        if d is not None and len(d): names.update({e: n for e, n in zip(d.emp, d.ename) if e and n})
    b = {'month': month, 'dim': calendar.monthrange(y, m)[1], 'last': int(last), 'tg': tg,
         'has_tdev': any('dn' in v for v in tg.values()), 'has_tgia': any('gn' in v for v in tg.values()), 'has_tpre': any('rn' in v for v in tg.values()),
         'dev': daily(dev, ['shop', 'day']), 'pdev': daily(pdev, ['shop', 'day']),                       # [shop, day, q, n]
         'gia': daily(giad, ['shop', 'day', 'grp']), 'pgia': daily(pgia, ['shop', 'day']),               # [shop, day, grp, q, n] / [shop, day, q, n]
         'sdev': daily(dev[dev.emp.fillna('') != ''], ['shop', 'emp', 'day']),                          # [shop, emp, day, q, n]
         'sgia': daily(giad[giad.emp != ''], ['shop', 'emp', 'day']),
         'pre': daily(pre, ['shop', 'day']), 'ppre': daily(ppre, ['shop', 'day']),                       # Prepay [shop, day, q, n]
         'spre': daily(pre[pre.emp != ''], ['shop', 'emp', 'day']),
         'gitems': daily(giad, ['shop', 'day', 'grp', 'desc']),                                          # [shop, day, grp, desc, q, n]
         'hours': [['G', *r] for r in daily(giad, ['shop', 'day', 'hour'])] + [['R', *r] for r in daily(pre, ['shop', 'day', 'hour'])],                             # [prod, shop, day, hour, q, n]
         'models': [], 'dev_detail_from': None}
    # each sale line per salesperson (Nami 1 Dec: show model + time in the staff ranking): [emp, shop, day, 'HH:MM', 'D'|'G', label, q, n]
    sl = []
    if lines is not None and len(lines):
        x = lines[lines.emp != '']
        sl += [[r.emp, r.shop, int(r.day), r.tm, 'D', (r.brand + ' ' + r.model).strip() if r.brand and not str(r.model).upper().startswith(str(r.brand).upper()) else r.model, round(float(r.q), 2), round(float(r.n), 2)] for r in x.itertuples()]
    g = giad[giad.emp != '']
    sl += [[r.emp, r.shop, int(r.day), r.tm, 'G', str(r.desc).split(',', 1)[1] if ',' in str(r.desc) else r.desc, round(float(r.q), 2), round(float(r.n), 2)] for r in g.itertuples()]
    x = pre[pre.emp != '']
    sl += [[r.emp, r.shop, int(r.day), r.tm, 'R', str(r.desc).split(',', 2)[2] if str(r.desc).count(',') >= 2 else r.desc, round(float(r.q), 2), round(float(r.n), 2)] for r in x.itertuples()]
    fo = _forms(month, shops)
    b['has_forms'] = fo is not None
    b.update(post=[], tol=[], spost=[], stol=[], funnel=[], lost=[], pmix=[], flines=[])
    if fo is not None:
        P, T = fo[fo.kind == 'P'], fo[fo.kind == 'T']
        b['post'] = daily(P[P.q > 0], ['shop', 'day']); b['tol'] = daily(T[T.q > 0], ['shop', 'day'])          # [shop, day, q, n]
        b['spost'] = daily(P[(P.q > 0) & (P.emp != '')], ['shop', 'emp', 'day']); b['stol'] = daily(T[(T.q > 0) & (T.emp != '')], ['shop', 'emp', 'day'])
        b['hours'] += [['P', *r] for r in daily(P[P.q > 0], ['shop', 'day', 'hour'])] + [['T', *r] for r in daily(T[T.q > 0], ['shop', 'day', 'hour'])]
        # offered vs closed per [kind, shop, day, closed, offered]; lost reasons [kind, shop, day, reason, ptype, n]; Postpay mix [shop, day, ptype, q, n]
        g = fo[fo.dup == 0].groupby(['kind', 'shop', 'day']).closed.agg(['sum', 'count'])
        b['funnel'] = [[k, sh, int(d), int(r['sum']), int(r['count'])] for (k, sh, d), r in g.iterrows()]
        lo = fo[fo.closed == 0].copy(); lo['reason'] = lo.reason.str.split(' – ').str[0].str.strip().replace('', 'ไม่ระบุ')
        b['lost'] = [[k, sh, int(d), rs, pt, int(n)] for (k, sh, d, rs, pt), n in lo.groupby(['kind', 'shop', 'day', 'reason', 'ptype']).size().items()]
        b['pmix'] = daily(P[P.q > 0].assign(ptype=P.ptype.replace('', 'ไม่ระบุ')), ['shop', 'day', 'ptype'])
        # every form entry (closed or not) for the Tracking section: [kind, emp, shop, day, 'HH:MM', closed, dup, channel, ptype, rev, reason, extra, phone last 4]
        b['flines'] = [[r.kind, r.emp, r.shop, int(r.day), r.tm, int(r.closed), int(r.dup), r.channel, r.ptype, round(float(r.rev), 2), r.reason, r.extra,
                        str(r.phone)[-4:] if isinstance(r.phone, str) and len(r.phone) >= 4 else ''] for r in fo.sort_values('ts').itertuples()]
        for r in fo[fo.q > 0].itertuples():
            if r.emp:
                lab = ('Postpay ' + r.ptype + (f' · แพ็กเกจ {r.rev:,.0f}' if r.rev else '')) if r.kind == 'P' else ('True Online' + (' · ' + r.extra if r.extra else ''))
                sl.append([r.emp, r.shop, int(r.day), r.tm, r.kind, lab, 1.0, round(float(r.n), 2)])
    b['slines'] = sorted(sl, key=lambda r: (r[2], r[3]))
    if lines is not None and len(lines):
        b['models'] = daily(lines, ['shop', 'day', 'brand', 'model'])                                    # [shop, day, brand, model, q, n]
        b['hours'] += [['D', *r] for r in daily(lines, ['shop', 'day', 'hour'])]
        b['dev_detail_from'] = int(lines.day.min())
    return b, dev, giad

def _forms(month, shops):
    f = _load(f'ln_forms_{month}.csv.gz')
    if f is None or not len(f): return None
    f = f[f.shop.isin(shops)].copy(); t = pd.to_datetime(f.ts, errors='coerce'); f = f[t.notna()]; t = t[t.notna()]
    f['day'] = t.dt.day; f['hour'] = t.dt.hour; f['tm'] = t.dt.strftime('%H:%M'); f['closed'] = _num(f.closed).astype(int); f['dup'] = _num(f.dup).astype(int)
    f['rev'] = _num(f.rev); f = f.fillna({'emp': '', 'ptype': '', 'reason': '', 'extra': '', 'channel': ''})
    f['q'] = ((f.closed == 1) & (f.dup == 0)).astype(float); f['n'] = f.rev.where(f.q == 1, 0.0)
    return f

# ---------- Product KPI sub-selection (Nami 5 Dec 2026): Device by brand / GIA by brand or type, with HQ's Target by Brand / GIA by category
def _bkey(b):
    import re
    return re.sub(r'\s*\(.*\)\s*$', '', str(b or '')).strip().upper() or 'อื่นๆ'
_IM = None
def _gcls(code, desc):
    """GIA line -> [brand, type] in the words of the GIA target file (brand without '(PVL)', type = item category: CASE, FILM, WEARABLE ...)"""
    global _IM
    import pdt
    if _IM is None:
        it = _load('perf_items.csv'); _IM = {r.code: (r.model, r.brand, r.cat) for r in it.itertuples()} if it is not None else {}
    code = str(code).strip()
    b = _IM[code][1] if code in _IM and isinstance(_IM[code][1], str) and _IM[code][1] else _brand_sub(code, desc, 'G', _IM)[0]
    return [_bkey(b), pdt.gia_type(code, desc, _IM)]

def _gmodel(code, desc):
    """GIA line -> model name: perf_items model, else the description without the group, H/S tag and colour (e.g. 'NOTHING BUDS NEO')"""
    _gcls(code, desc)  # loads _IM
    code = str(code).strip()
    if code in _IM and isinstance(_IM[code][0], str) and _IM[code][0].strip(): return _IM[code][0].strip()
    p = [x.strip().upper() for x in str(desc).split(',')][1:]
    p = [x for x in p if x and x not in ('H/S', 'HS', 'IOT')]
    return ' '.join(p[:2]) or str(desc)

ATTACH_SEC = 60 * 60  # GIA by the same salesperson within ±1 hour of a Device order counts as sold with it (Nami 16 Dec 2026, was ±30 min)

def _attach(dev, gia):
    """GIA sold with a Device (Nami 15 Dec 2026: Attach Rate): same shop and day, and either the same bill time to the second (the same bill,
    whoever keyed it) or the same salesperson within ATTACH_SEC (±1 hour). Each GIA line goes to the nearest Device line.
    -> ({device index: [GIA qty, GIA net]}, {GIA indexes sold with a Device})"""
    da, ga = {}, set()
    if dev is None or not len(dev) or gia is None or not len(gia): return da, ga
    dv = dev[dev.q > 0]
    by = {}
    for r in dv.itertuples(): by.setdefault((r.shop, r.day), []).append(r)
    for r in gia[gia.q > 0].itertuples():
        best = None
        for d in by.get((r.shop, r.day), ()):
            dt = abs(int(r.sec) - int(d.sec))
            if dt == 0 or (r.emp and r.emp == d.emp and dt <= ATTACH_SEC):
                if best is None or dt < best[0]: best = (dt, d.Index)
        if best is None: continue
        ga.add(r.Index); x = da.setdefault(best[1], [0, 0]); x[0] = round(x[0] + float(r.q), 2); x[1] = round(x[1] + float(r.n), 2)
    return da, ga

def _sub_targets(months, shops):
    """{month: {shop: {D: {brand: [q, n]}, Dm: {'BRAND|MODEL': [q, n]}, Gb: {brand: [q, n]}, Gt: {type: [q, n]}}}}"""
    out = {}
    b = _load('perf_brand_target.csv'); g = _load('perf_gia_target.csv')
    for m in months:
        o = {}
        if b is not None:
            x = b[(b.month == m) & b.shop.isin(shops)].assign(k=lambda d: d.brand.map(_bkey), q=lambda d: _num(d.tq), n=lambda d: _num(d.tn))
            for (sh, k), r in x.groupby(['shop', 'k'])[['q', 'n']].sum().iterrows():
                if r.q or r.n: o.setdefault(sh, {}).setdefault('D', {})[k] = [round(float(r.q), 3), round(float(r.n), 2)]
            # by model (Nami 5 Dec 2026): key 'BRAND|MODEL' (model = item-master model, the same words as the sale lines)
            x = x.assign(mk=lambda d: d.k + '|' + d.model.fillna('').str.strip().str.upper())
            for (sh, k), r in x.groupby(['shop', 'mk'])[['q', 'n']].sum().iterrows():
                if r.q or r.n: o.setdefault(sh, {}).setdefault('Dm', {})[k] = [round(float(r.q), 3), round(float(r.n), 2)]
        if g is not None:
            x = g[(g.month == m) & g.shop.isin(shops)].assign(b=lambda d: d.brand.map(_bkey), t=lambda d: d['sub'].fillna('OTHERS').str.strip().str.upper(), q=lambda d: _num(d.tq), n=lambda d: _num(d.tn))
            for dim, col in (('Gb', 'b'), ('Gt', 't')):
                for (sh, k), r in x.groupby(['shop', col])[['q', 'n']].sum().iterrows():
                    if r.q or r.n: o.setdefault(sh, {}).setdefault(dim, {})[k] = [round(float(r.q), 3), round(float(r.n), 2)]
        if o: out[m] = o
    return out

# ---------- Lower North Sale Monitoring (new /ln/ page, Nami 2 Dec 2026): whole-year daily series, targets, 8779 split, staff, sale lines
SPLIT_SHEETS = {'P': 'POST', 'D': 'Device', 'G': 'GIA', 'T': 'TOL', 'R': 'PREPAID'}
MONS3 = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

# ---------- War Room (Nami 2 Dec 2026): focus boards (Battle products, loans, game plans) from an uploaded 'War Room' xlsx / Google Sheet
WAR_COLS = [('board', ('board', 'บอร์ด', 'กระดาน', 'หมวด')), ('title', ('หัวข้อ', 'title', 'topic', 'ชื่อ')), ('prod', ('สินค้า', 'product')),
            ('match', ('คำค้น', 'match', 'keyword', 'รุ่น')), ('start', ('เริ่ม', 'start', 'from')), ('end', ('สิ้นสุด', 'ถึง', 'end', 'to')),
            ('target', ('เป้า', 'target')), ('actual', ('ยอดทำได้', 'actual', 'ทำได้')), ('unit', ('หน่วย', 'unit')), ('shops', ('สาขา', 'shop')),
            ('owner', ('ผู้รับผิดชอบ', 'owner', 'ผู้ดูแล')), ('status', ('สถานะ', 'status')), ('note', ('หมายเหตุ', 'note', 'game plan', 'แผน'))]

def merge_warroom(fp):
    """'War Room*.xlsx' (sheet 'WarRoom', else the first sheet; header row = first row) -> state/ln_warroom.json {asof, file, items: [...]}.
    Battle rows with สินค้า Device / GIA and a คำค้นรุ่น are counted from the sales lines on the page; other rows use ยอดทำได้ typed in the file."""
    x = pd.read_excel(fp, sheet_name=None, dtype=object) if str(fp).lower().endswith(('.xlsx', '.xlsm', '.xls')) else {'csv': pd.read_csv(fp, dtype=object)}
    name = next((n for n in x if n.replace(' ', '').lower() == 'warroom'), next(iter(x)))
    d = x[name].dropna(how='all'); cols = {}
    for c in d.columns:
        lc = str(c).strip().lower()
        for k, keys in WAR_COLS:
            if k not in cols.values() and any(lc.startswith(w) for w in keys): cols[c] = k; break
    d = d.rename(columns=cols)
    def txt(v):
        if v is None: return ''
        if isinstance(v, str): return v.strip()
        if isinstance(v, float) and v.is_integer(): v = int(v)
        try: return '' if pd.isna(v) else str(v).strip()
        except (TypeError, ValueError): return str(v).strip()
    def day(v):
        if txt(v) == '': return ''
        if isinstance(v, (datetime.date, pd.Timestamp)): t = pd.Timestamp(v)
        else:
            import re
            v = txt(v); m = re.match(r'^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$', v)  # d/m/y as typed in Thailand (Buddhist years allowed)
            if m:
                y = int(m.group(3)); y = y + 2000 if y < 100 else y; y = y - 543 if y > 2400 else y
                try: t = pd.Timestamp(y, int(m.group(2)), int(m.group(1)))
                except ValueError: t = pd.NaT
            else: t = pd.to_datetime(v, errors='coerce')
        if pd.isna(t): return ''
        if t.year > 2400: t = t.replace(year=t.year - 543)
        return t.strftime('%Y-%m-%d')
    def num(v):
        t = pd.to_numeric(pd.Series([v]), errors='coerce')[0]
        return None if pd.isna(t) else float(t)
    items = []
    for r in d.to_dict('records'):
        title = txt(r.get('title'))
        if not title: continue
        pr = txt(r.get('prod')).lower(); pr = 'D' if pr.startswith(('device', 'h/s', 'มือถือ')) else 'G' if pr.startswith('gia') else ''
        items.append({'board': txt(r.get('board')) or 'Game Plan', 'title': title, 'prod': pr, 'match': txt(r.get('match')), 'start': day(r.get('start')), 'end': day(r.get('end')),
                      'target': num(r.get('target')), 'actual': num(r.get('actual')), 'unit': txt(r.get('unit')),
                      'shops': [s.strip() for s in txt(r.get('shops')).replace(';', ',').split(',') if s.strip()], 'owner': txt(r.get('owner')),
                      'status': txt(r.get('status')), 'note': txt(r.get('note'))})
    out = {'asof': (datetime.datetime.utcnow() + datetime.timedelta(hours=7)).strftime('%Y-%m-%d %H:%M'), 'file': os.path.basename(str(fp)), 'items': items}
    json.dump(out, open(_p('ln_warroom.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'ln: war room {len(items)} items from {out["file"]} ({", ".join(sorted({i["board"] for i in items}))})')

PHASE_COLS = {'P': ('POST',), 'D': ('DEVICE',), 'G': ('GIA',), 'T': ('TOL', 'TRUE ONLINE'), 'R': ('PRE', 'PREPAID', 'PREPAY')}

def _phasing_daily(xlsx):
    """Nami 16 Dec 2026: 'December Phasing Weekday Weekend 8-7-7-9' xlsx. Per product: share of each 8-7-7-9 period from last month's
    Net Amount ('<Mon> Data' sheet), split inside the period by a Weekend/Weekday index (avg per WE day ÷ avg per WD day of that period
    last month) -> one weight per day. Reads the '<Mon> Daily' sheet (Day / Date / '<product> %' columns, cached values); if the cached
    values are missing it recomputes them from the Net Amount sheet. Returns (month 'YYYY-MM', {P/D/G/T/R: [day 1 .. day D]}) or None."""
    import re, openpyxl
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    def hdr(ws):
        for r in ws.iter_rows(min_row=1, max_row=5):
            h = [str(c.value).strip().upper() if c.value is not None else '' for c in r]
            if 'DAY' in h: return r[0].row, h
        return None, None
    def pcol(h, suffix):
        out = {}
        for k, keys in PHASE_COLS.items():
            for i, c in enumerate(h):
                if c.endswith(suffix) and c[:-len(suffix)].strip() in keys: out[k] = i; break
        return out
    daily = next((ws for ws in wb if hdr(ws)[0] and pcol(hdr(ws)[1], '%')), None)
    base = next((ws for ws in wb if hdr(ws)[0] and pcol(hdr(ws)[1], 'NET AMOUNT')), None)
    if daily is None and base is None: return None
    month = None
    if daily is not None:
        r0, h = hdr(daily); cols = pcol(h, '%'); dc = h.index('DATE') if 'DATE' in h else None
        rows = [r for r in daily.iter_rows(min_row=r0 + 1, values_only=True) if isinstance(r[h.index('DAY')], (int, float))]
        if dc is not None and isinstance(rows[0][dc], datetime.datetime): month = rows[0][dc].strftime('%Y-%m')
        out = {k: [r[i] for r in rows] for k, i in cols.items()}
        if not all(isinstance(v, (int, float)) for vs in out.values() for v in vs): out = None
    else: out = None
    if month is None:
        m = re.search(r'(?<![a-z])(' + '|'.join(MONS3) + r')', (daily or base).title.lower() + ' ' + os.path.basename(xlsx).lower())
        now = datetime.date.today(); mo = MONS3.index(m.group(1)) + 1 if m else now.month
        month = f'{now.year + (mo < now.month - 6)}-{mo:02d}'
    y, mo = map(int, month.split('-')); D = (datetime.date(y + mo // 12, mo % 12 + 1, 1) - datetime.timedelta(days=1)).day
    if out is None:  # recompute from last month's Net Amount
        r0, h = hdr(base); cols = pcol(h, 'NET AMOUNT')
        rows = [r for r in base.iter_rows(min_row=r0 + 1, values_only=True) if isinstance(r[h.index('DAY')], (int, float))]
        bm = re.search(r'(?<![a-z])(' + '|'.join(MONS3) + r')', base.title.lower())  # base month = the sheet's name ('Oct Data'), else last month
        pm = MONS3.index(bm.group(1)) + 1 if bm else (12 if mo == 1 else mo - 1); py = y - (pm > mo)
        def per(d, n): return 0 if d <= 8 else 1 if d <= 15 else 2 if d <= 22 else 3
        we = lambda yy, mm, d: datetime.date(yy, mm, d).weekday() >= 5
        out = {}
        for k, i in cols.items():
            v = {int(r[h.index('DAY')]): float(r[i] or 0) for r in rows}; tot = sum(v.values()); w = []
            for b in range(4):
                pd_ = [d for d in v if per(d, 0) == b]; cd = [d for d in range(1, D + 1) if per(d, 0) == b]
                wd = [v[d] for d in pd_ if not we(py, pm, d)]; wk = [v[d] for d in pd_ if we(py, pm, d)]
                idx = (sum(wk) / len(wk)) / (sum(wd) / len(wd)) if wk and wd and sum(wd) else 1.0
                nwd = sum(1 for d in cd if not we(y, mo, d)); nwe = len(cd) - nwd
                a = sum(v[d] for d in pd_) / tot / (nwd + idx * nwe)
                w.append((a, a * idx))
            out[k] = [w[per(d, 0)][1 if we(y, mo, d) else 0] for d in range(1, D + 1)]
    out = {k: [round(float(a) / sum(vs), 7) for a in vs] for k, vs in out.items() if len(vs) == D and sum(vs) > 0}
    return month, out

def merge_split(xlsx, month=None):
    """'Summary_877X <Mon>' xlsx: one sheet per product, rows = week buckets 8 / 7 / 7 / 9 days, column AVG (3-month average Net) ->
    state/ln_split.json {month: {P/D/G/T/R: [w1, w2, w3, w4]}} or, from a 'Phasing' file, one weight per day of the month (shares of the month target per bucket; the page uses the latest month <= the one shown)"""
    import re
    ph = _phasing_daily(xlsx) if 'phasing' in os.path.basename(str(xlsx)).lower() else None
    if ph and ph[1]:  # Nami 16 Dec 2026: daily weights (8-7-7-9 periods × Weekday/Weekend index, per product)
        mo, out = ph; month = month or mo
        allx = json.load(open(_p('ln_split.json'))) if os.path.exists(_p('ln_split.json')) else {}
        allx[month] = out; json.dump(allx, open(_p('ln_split.json'), 'w'), indent=1)
        print(f'ln: 8779 WD/WE phasing {month}: ' + ' · '.join(f'{k} WD {min(v):.2%}–WE {max(v):.2%}' for k, v in out.items())); return
    x = pd.read_excel(xlsx, sheet_name=None, header=None)
    if month is None:
        m = re.search(r'(?<![a-z])(' + '|'.join(MONS3) + r')(?![a-z])', os.path.basename(xlsx).lower())
        now = datetime.date.today(); mo = MONS3.index(m.group(1)) + 1 if m else now.month
        month = f'{now.year + (mo < now.month - 6)}-{mo:02d}'
    out = {}
    for k, sh in SPLIT_SHEETS.items():
        d = x.get(sh)
        if d is None: continue
        hdr = next(i for i in range(len(d)) if 'AVG' in [str(v).strip() for v in d.iloc[i]])
        col = [str(v).strip() for v in d.iloc[hdr]].index('AVG')
        v = [float(d.iloc[hdr + 1 + i, col]) for i in range(4)]; t = sum(v)
        out[k] = [round(a / t, 6) for a in v]
    allx = json.load(open(_p('ln_split.json'))) if os.path.exists(_p('ln_split.json')) else {}
    allx[month] = out; json.dump(allx, open(_p('ln_split.json'), 'w'), indent=1)
    print(f'ln: 8779 split {month}: ' + ' · '.join(f'{k} ' + '/'.join(f'{a:.0%}' for a in v) for k, v in out.items()))

def _months_upto(month):
    y, m = map(int, month.split('-')); out = [f'{y - 1}-12'] + [f'{y}-{i:02d}' for i in range(1, m + 1)]
    return out

def _kday(y0, month, day):
    y, m = map(int, month.split('-')); return (datetime.date(y, m, int(day)) - datetime.date(y0, 1, 1)).days + 1

def _month_targets(month, shops):
    """{shop: {P/D/G/T/R: [q, n]}} for one month (same sources as _targets)"""
    t = _targets(month, shops); out = {}
    x = _load('ln_targets_extra.csv')  # older shop targets found in Nami's Drive (e.g. GIA_Target_by_Shop.csv, Aug 2026: HANDSET = Device, ACC = GIA)
    if x is not None:
        key = {'P': ('pq', 'pn'), 'D': ('dq', 'dn'), 'G': ('gq', 'gn'), 'T': ('oq', 'on'), 'R': ('rq', 'rn')}
        for r in x[(x.month == month) & x.shop.isin(shops)].itertuples():
            a, b = key[r.product]; v = t.setdefault(r.shop, {})
            if a not in v and b not in v: v[a] = float(r.q); v[b] = float(r.n)
    for sh, v in t.items():
        o = {}
        for k, (a, b) in {'P': ('pq', 'pn'), 'D': ('dq', 'dn'), 'G': ('gq', 'gn'), 'T': ('oq', 'on'), 'R': ('rq', 'rn')}.items():
            if a in v or b in v: o[k] = [round(v.get(a, 0), 2), round(v.get(b, 0), 2)]
        if o: out[sh] = o
    return out

def _hist_dev(month, shops):
    """Device per shop x day x emp: perf_dev_<month> when kept, else perf_allprod (Jul 2026 on)"""
    d = _dev_days(month, shops)
    if len(d): return d[['day', 'shop', 'emp', 'q', 'n']]
    a = _load('perf_allprod.csv')
    if a is None: return d
    a = a[(a['product'] == 'Device') & (a.month == month) & a.shop.isin(shops)].copy()
    a['day'] = _num(a.day).astype(int); a['q'] = _num(a.q); a['n'] = _num(a.n); a['emp'] = a.emp.fillna('')
    return a[['day', 'shop', 'emp', 'q', 'n']]

def _hist_raw(month, shops, fn):
    """Postpay / True Online from HQ rawdata (perf_post / perf_tol) for months without form data"""
    a = _load(fn)
    if a is None: return pd.DataFrame(columns=['day', 'shop', 'emp', 'q', 'n'])
    a = a[(a.month == month) & a.shop.isin(shops)].copy(); a['day'] = _num(a.day).astype(int); a['q'] = _num(a.q); a['n'] = _num(a.n); a['emp'] = ''
    return a[['day', 'shop', 'emp', 'q', 'n']]

def _monitor(month, shops, names):
    y0 = int(month[:4]); ms = _months_upto(month); ds, ss, tg, itg, src = [], [], {}, {}, {}
    it = _load('perf_ind_targets.csv'); ip = _load('ind_targets.csv')
    staff_months = set(ms[-3:])  # staff detail: the latest 3 months (individual targets exist from Oct 2026)
    for m in ms:
        y, mo = map(int, m.split('-'))
        parts = {'D': _hist_dev(m, shops), 'G': _gia(m, shops), 'R': _prepay(m, shops)}
        fo = _forms(m, shops)
        if fo is not None:
            parts['P'] = fo[(fo.kind == 'P') & (fo.q > 0)]; parts['T'] = fo[(fo.kind == 'T') & (fo.q > 0)]; src[m] = 'form'
        else:
            parts['P'] = _hist_raw(m, shops, 'perf_post.csv'); parts['T'] = _hist_raw(m, shops, 'perf_tol.csv'); src[m] = 'raw'
        for k, d in parts.items():
            if d is None or not len(d): continue
            d = d.assign(k=[_kday(y0, m, x) for x in d.day])
            ds += [[k, *r] for r in daily(d, ['shop', 'k'])]
            if m in staff_months:
                e = d[d.emp.fillna('').astype(str) != '']
                ss += [[k, *r] for r in daily(e, ['shop', 'emp', 'k'])]
                if 'ename' in e: names.update({a: b for a, b in zip(e.emp, e.ename) if a and isinstance(b, str) and b})
        mt = _month_targets(m, shops)
        if mt: tg[m] = mt
        if m in staff_months:
            o = {}
            if it is not None:
                for r in it[(it.month == m) & it.shop.isin(shops)].itertuples():
                    k = {'Postpay': 'P', 'Device': 'D', 'GIA': 'G', 'True Online': 'T'}.get(r.product)
                    if not k: continue
                    e = o.setdefault(r.emp, {'s': r.shop, 'r': r.role}); e[k] = [float(_num(pd.Series([r.q]))[0]), float(_num(pd.Series([r.n]))[0])]
                    if isinstance(r.name, str): names.setdefault(r.emp, r.name)
            if ip is not None:
                for r in ip[(ip.month == m) & ip.shop.isin(shops)].itertuples():
                    e = o.setdefault(r.emp, {'s': r.shop, 'r': r.role}); e['R'] = [float(_num(pd.Series([r.pu]))[0]), float(_num(pd.Series([r.pn]))[0])]
            if o: itg[m] = o
    # sale lines (current + previous month): [k, 'HH:MM', prod, shop, emp, label, q, n(, method, channel for Postpay / True Online)]
    tl = []
    for m in ms[-2:]:
        lines = _dev_lines(m, shops)
        g = _gia(m, shops)
        da, ga = _attach(lines, g)
        if lines is not None and len(lines):
            # + [GIA qty, GIA net] sold with this Device line (Nami 15 Dec 2026: GIA Attach Rate)
            tl += [[_kday(y0, m, r.day), r.tm, 'D', r.shop, r.emp, (r.brand + ' ' + r.model).strip() if r.brand and not str(r.model).upper().startswith(str(r.brand).upper()) else r.model, round(float(r.q), 2), round(float(r.n), 2),
                    None, None, _bkey(r.brand), _bkey(r.brand) + '|' + str(r.model).strip().upper(), *da.get(r.Index, [0, 0])] for r in lines.itertuples()]
        # + [model, 1 = sold with a Device] (Nami 15 Dec 2026: GIA down to the model, Attach Rate)
        tl += [[_kday(y0, m, r.day), r.tm, 'G', r.shop, r.emp, (r.grp + ' · ' + (str(r.desc).split(',', 1)[1] if ',' in str(r.desc) else str(r.desc))), round(float(r.q), 2), round(float(r.n), 2),
                None, None, *_gcls(r.code, r.desc), _gmodel(r.code, r.desc), int(r.Index in ga)] for r in g.itertuples()]
        pr = _prepay(m, shops)
        tl += [[_kday(y0, m, r.day), r.tm, 'R', r.shop, r.emp, str(r.desc).split(',', 2)[2] if str(r.desc).count(',') >= 2 else str(r.desc), round(float(r.q), 2), round(float(r.n), 2)] for r in pr.itertuples()]
        fo = _forms(m, shops)
        if fo is not None:
            for r in fo[fo.q > 0].itertuples():
                lab = (r.ptype or 'Postpay') + (f' · แพ็กเกจ {r.rev:,.0f}' if r.rev else '') if r.kind == 'P' else ('True Online' + (' · ' + r.extra if r.extra else ''))
                tl.append([_kday(y0, m, r.day), r.tm, r.kind, r.shop, r.emp, lab, 1.0, round(float(r.n), 2), r.ptype if r.kind == 'P' else '', r.channel])  # + sales method (Postpay type) and channel (Walk-In / Service To Sale)
    tl.sort(key=lambda r: (r[0], r[1]))
    # sale closing from the forms (Nami 2 Dec 2026): every entry closed or not, repeated numbers once: [kind, shop, emp, k, closed, reason]
    fc = []
    for m in ms:
        fo = _forms(m, shops)
        if fo is None: continue
        for r in fo[fo.dup == 0].itertuples():
            rs = '' if r.closed else (str(r.reason).split(' – ')[0].strip() or 'ไม่ระบุ')
            fc.append([r.kind, r.shop, r.emp, _kday(y0, m, r.day), int(r.closed), rs])
    sp = json.load(open(_p('ln_split.json'))) if os.path.exists(_p('ln_split.json')) else {}
    return {'y0': y0, 'ds': ds, 'ss': ss, 'tgm': tg, 'itg': itg, 'tl': tl, 'split': sp, 'psrc': src, 'fc': fc}

# ---------- Stock tab (Nami 2 Dec 2026): stock per shop x code, cover weeks vs the last 28 days, out-of-stock days and lost sales
def _sprod(name):
    import perf, gia
    n = str(name).strip(); p = [x.strip().upper() for x in n.split(',')]
    if 'DEMO' in p: return None
    if p[0] == 'SIM' and len(p) > 1 and p[1] == 'PRE': return 'R'
    if perf.is_device(n): return 'D'
    if gia.group(n): return 'G'
    return None

def add_stock(st, asof):
    """every stock_balance_report -> state/ln_stock_hist.csv.gz [asof, shop, code, name, prod, qty] (MAIN_STOCK, no DEMO, Lower North shops; 120 days kept)"""
    import perf
    sh = perf.shops()
    if not sh or not asof: return
    pn = 'PRODUCT_NAME' if 'PRODUCT_NAME' in st else 'PN'
    k = st[st.SHOP_CODE.astype(str).str.strip().isin(sh)].copy()
    if 'LOCATION_NAME' in k: k = k[k.LOCATION_NAME.astype(str).str.strip().str.upper() == 'MAIN_STOCK']
    k['name'] = k[pn].astype(str).str.strip(); k['prod'] = k.name.map(_sprod); k = k[k['prod'].notna()]
    k['qty'] = pd.to_numeric(k.AMOUNT, errors='coerce').fillna(1) if 'AMOUNT' in k else 1.0
    k['shop'] = k.SHOP_CODE.astype(str).str.strip(); k['code'] = k.PRODUCT_CODE.astype(str).str.strip()
    snap = k.groupby(['shop', 'code', 'name', 'prod'], as_index=False).qty.sum(); snap.insert(0, 'asof', asof)
    h = _load('ln_stock_hist.csv.gz')
    out = pd.concat([h[h['asof'] != asof], snap.astype(str)]) if h is not None else snap.astype(str)
    cut = (pd.Timestamp(asof[:10]) - pd.Timedelta(days=120)).strftime('%Y-%m-%d')
    out[out['asof'].str[:10] >= cut].sort_values(['asof', 'shop', 'code']).to_csv(_p('ln_stock_hist.csv.gz'), index=False, compression='gzip')
    print(f'ln: stock {asof}: {len(snap)} shop x code · units', snap.groupby('prod').qty.sum().to_dict())

def _code_sales(months, shops):
    """sale lines per shop x code x date (Device ln_dev, GIA gia_sales, Prepay sim): DataFrame [shop, code, name, prod, date, q, n]"""
    out = []
    for m in months:
        for fn, prod in ((f'ln_dev_{m}.csv.gz', 'D'), (f'gia_sales_{m}.csv.gz', 'G'), (f'sim_{m}.csv.gz', 'R')):
            s = _load(fn)
            if s is None or not len(s): continue
            s = s[s.SHOP_CODE.isin(shops)].copy(); bd = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce'); s = s[bd.notna()]; bd = bd[bd.notna()]
            net = _num(s.NET_AMOUNT)
            if prod == 'R':
                q = s.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0).astype(float); net = net * q
            else: q = _num(s.QTY)
            if prod == 'G': keep = s.DESCRIPTION.map(_sprod) == 'G'; s, bd, q, net = s[keep], bd[keep], q[keep], net[keep]
            out.append(pd.DataFrame({'shop': s.SHOP_CODE, 'code': s.PRODUCT_CODE.astype(str).str.strip(), 'name': s.DESCRIPTION.fillna(''), 'prod': prod,
                                     'date': bd.dt.normalize(), 'q': q.astype(float), 'n': net}))
    return pd.concat(out) if out else pd.DataFrame(columns=['shop', 'code', 'name', 'prod', 'date', 'q', 'n'])

APPLE_B = {'IPHONE': 'APPLE', 'IPAD': 'APPLE', 'SUPLIFE (PVL)': 'SUPLIFE'}
BRAND_WORDS = ('OPPO', 'VIVO', 'HONOR', 'HUAWEI', 'REALME', 'TECNO', 'INFINIX', 'NOTHING', 'ALLDOCUBE', 'XIAOMI', 'TRUE', 'SAMSUNG')
def _series(model, brand):
    """Device sub brand = series: GALAXY A/S/Z/TAB, IPHONE 17 / 17E, IPAD AIR, RENO, V, Y, X, REDMI NOTE, ..."""
    import re
    t = [x for x in str(model).upper().replace('+', ' ').split() if x]
    if not t: return brand or 'อื่นๆ'
    if t[0] == 'IPHONE': return 'IPHONE ' + (t[1] if len(t) > 1 else '')
    if t[0] == 'IPAD': return 'IPAD ' + t[1] if len(t) > 1 and t[1] in ('AIR', 'PRO', 'MINI') else 'IPAD'
    if t[0] == 'GALAXY' and len(t) > 1: m = re.match(r'[A-Z]+', t[1]); return 'GALAXY ' + (m.group(0) if m else t[1])
    if t[0] in BRAND_WORDS and len(t) > 1: t = t[1:]
    if t[0] in ('REDMI', 'RM'): return 'REDMI NOTE' if len(t) > 1 and t[1] == 'NOTE' else 'REDMI'
    if t[0].startswith('FIND'): return (brand + ' FIND X').strip()
    m = re.match(r'[A-Z]+', t[0])
    if brand in ('', 'อื่นๆ'): return t[0]
    return (brand + ' ' + m.group(0)) if m else (brand + ' ' + re.sub(r'\D', '', t[0])[:2] + ' SERIES' if brand else t[0])

def _brand_sub(code, name, prod, im):
    """[brand, sub brand] for the Stock tab. Device: brand + series. GIA: brand + item category (Case, Film, Watch ...). Prepay: TrueMove H + package family."""
    import perf, gia
    p = [x.strip().upper() for x in str(name).split(',')]
    if prod == 'R':
        pk = ' '.join(p[2:]).replace('\xa0', ' ').split('_')[0].replace('TMH2 ', '').strip()
        return ['TRUEMOVE H', pk.split(' ')[0] if pk else 'อื่นๆ']
    if code in im:
        model, b, cat = im[code]; b = APPLE_B.get(b, b) or 'อื่นๆ'
        if prod == 'D': return [b, _series(model, b)]
        return [b, (cat.split('/')[-1].strip() if isinstance(cat, str) and cat else gia.group(name) or 'อื่นๆ').upper()]
    b = next((perf.BRAND_TOK[t] for t in p[1:5] for t in [t.split(' ')[0].split('_')[0]] if t in perf.BRAND_TOK), '')
    b = APPLE_B.get(b, b) or 'อื่นๆ'
    if prod == 'D':
        if p[0] == 'IPAD' or (len(p) > 1 and p[1].startswith('IPAD')): return ['APPLE', 'IPAD']
        if len(p) > 1 and p[1].startswith('IPH'): return ['APPLE', 'IPHONE ' + (p[1].split(' ')[1] if ' ' in p[1] else '').replace('PROMAX', '').replace('PRO', '').replace('PLUS', '')]
        if b == 'อื่นๆ' and len(p) > 1: b = p[1].split(' ')[0]
        return [b, _series(' '.join(p[2:4]) if p[1] in ('SS', 'SAMSUNG') else ' '.join(p[1:3]), b)]
    return [b, (gia.group(name) or 'อื่นๆ').upper()]

COLORS = {'BK', 'BL', 'WH', 'SV', 'GD', 'GY', 'GR', 'LV', 'OR', 'PK', 'RD', 'YL', 'PP', 'BLACK', 'WHITE', 'BLUE', 'GREEN', 'GRAY', 'GREY', 'SILVER', 'GOLD', 'PINK', 'PURPLE',
          'RED', 'ORANGE', 'YELLOW', 'NAVY', 'MINT', 'CREAM', 'TITANIUM', 'VIOLET', 'LAVENDER', 'BROWN', 'BEIGE'}
def _model(code, name, prod, im):
    """model without colour (Device / GIA 'by model' view): item master model, else the name minus colour / part-number tokens"""
    if code in im and isinstance(im[code][0], str) and im[code][0]: return im[code][0].upper()
    p = [x.strip().upper() for x in str(name).split(',')]
    if prod == 'R': return _slabel(name, prod)
    keep = [x for x in p[1:] if x and x.split(' ')[0] not in COLORS and not x.endswith(('ZP/A', 'ZA/A', 'TH/A')) and x not in ('DM', 'SEED', 'M2M')]
    return ' '.join(keep) or name

def _stock_view(y0, last_date, shops):
    h = _load('ln_stock_hist.csv.gz')
    if h is None or not len(h): return None
    h['qty'] = _num(h.qty); snaps = sorted(h['asof'].unique()); cur = snaps[-1]
    end = pd.Timestamp(last_date); start28 = end - pd.Timedelta(days=27)
    ms = sorted({d.strftime('%Y-%m') for d in pd.date_range(end - pd.Timedelta(days=120), end, freq='D')})
    sl = _code_sales(ms, shops); sl = sl[sl.date <= end]
    k = lambda d: (pd.Timestamp(d).normalize() - pd.Timestamp(y0, 1, 1)).days + 1
    now = h[h['asof'] == cur].set_index(['shop', 'code'])
    seen = h[h.qty > 0].groupby(['shop', 'code'])['asof'].max()
    names = {**{(r.shop, r.code): (r.name, r.prod) for r in h.itertuples()}, **{(r.shop, r.code): (r.name, r.prod) for r in sl.drop_duplicates(['shop', 'code']).itertuples()}}
    recent_h = set(h[h['asof'].str[:10] >= (end - pd.Timedelta(days=45)).strftime('%Y-%m-%d')].set_index(['shop', 'code']).index)
    it = _load('perf_items.csv'); im = {r.code: (r.model, r.brand, r.cat) for r in it.itertuples()} if it is not None else {}
    g = sl.groupby(['shop', 'code'])
    items = []
    keys = set(now.index) | set(sl[sl.date >= end - pd.Timedelta(days=55)].set_index(['shop', 'code']).index) | recent_h
    first_sale = sl.groupby('prod').date.min().to_dict()
    for key in keys:
        name, prod = names.get(key, ('', None))
        if not prod: continue
        stock = float(now.qty.get(key, 0)) if key in now.index else 0.0
        x = g.get_group(key) if key in g.groups else sl.iloc[0:0]
        w = x[x.date >= start28]; s28q, s28n = float(w.q.sum()), float(w.n.sum())
        pos = x[x.q > 0]; last_sale = pos.date.max() if len(pos) else None
        ls = seen.get(key); last_seen = pd.Timestamp(ls[:10]) if isinstance(ls, str) else None
        oos = None; lost_q = lost_n = 0.0; rate = price = 0.0
        if stock <= 0:
            c = [d for d in (last_sale, last_seen) if d is not None]
            if c:
                oos = max(c)
                base = x[(x.date > oos - pd.Timedelta(days=28)) & (x.date <= oos)]
                rate = max(0.0, float(base.q.sum())) / 28  # units per day over the 28 days before the stock ran out (conservative where history is shorter)
                bq = float(base.q.sum()); price = float(base.n.sum()) / bq if bq > 0 else (float(pos.n.sum()) / float(pos.q.sum()) if len(pos) and pos.q.sum() > 0 else 0.0)
                days = min(28, max(0, (end - oos).days)); lost_q = rate * days; lost_n = lost_q * price  # counted for at most 28 days (older gaps are usually ended models)
        items.append([key[0], prod, key[1], _slabel(name, prod), stock, round(s28q, 2), round(s28n, 2), k(last_sale) if last_sale is not None else None,
                      k(last_seen) if last_seen is not None else None, k(oos) if oos is not None else None, round(lost_q, 2), round(lost_n, 2), round(price, 2), *_brand_sub(key[1], name, prod, im), _model(key[1], name, prod, im)])
    return {'asof': cur, 'snaps': snaps, 'items': items, 'sales_from': {p: k(d) for p, d in first_sale.items()}}

def _slabel(name, prod):
    p = [x.strip() for x in str(name).split(',')]
    if prod == 'R': return ' '.join(p[2:]) or name
    if prod == 'G': return ' '.join(p[1:]) or name
    return ' '.join(p[1:]) or name

# ---------- extra targets (Nami 5 Dec 2026): Apple Sheep / Extended Service / Mobile Care / Retention Churn Cap per shop and staff (xtarget.py)
XT_PRODS = ('AS', 'EXT', 'TMC', 'CHURN', 'DSELL')
def _xtargets(shops):
    t = _load('x_targets.csv')
    if t is None or not len(t): return None
    month = t.month.max(); t = t[(t.month == month) & t.shop.isin(shops)].copy(); t['q'] = _num(t.q); t['n'] = _num(t.n)
    def pack(g):
        o = {}
        for p in XT_PRODS:
            x = g[g['prod'] == p]
            if not len(x): continue
            o[p] = [round(float(x[x['sub'] == k].n.sum()), 2) for k in ('TMH', 'TOL', 'TVS')] if p in ('CHURN', 'DSELL') else [round(float(x.q.sum()), 2), round(float(x.n.sum()), 2)]
        return o
    sh = {c: pack(g) for c, g in t[t.level == 'shop'].groupby('shop')}
    em = {}
    for e, g in t[t.level == 'emp'].groupby('emp'):
        em[e] = {'s': g.shop.mode().iat[0], **pack(g)}
    ver = {p: t[t['prod'] == p].ver.iat[0] for p in XT_PRODS if (t['prod'] == p).any()}
    act = {}   # shop-level actuals of the KPI files (perf_lon): TMC units, Extended baht (latest file of the month)
    lon = _load('perf_lon.csv')
    if lon is not None:
        lon = lon[(lon.month == month) & lon.shop.isin(shops) & lon.kpi.isin(['TMC', 'EXTW'])]
        for k, g in lon.groupby('kpi'):
            g = g[g['asof'] == g['asof'].max()]; key = 'TMC' if k == 'TMC' else 'EXT'
            act[key] = {'asof': g['asof'].iat[0], 'v': {r.shop: float(r.num or 0) for r in g.itertuples()}}
    return {'m': month, 'ver': ver, 's': sh, 'e': em, 'a': act}

LN_AREA = 'UPC - Lower North'  # column 'เขต 1' of the roster
MP_HIDE = {'RM', 'ASST_Sales', 'Ret_master', 'FRM', 'Rescue'}  # roster roles not shown as Staff on the page (Nami 3 Dec 2026)
def build():
    t = _load('perf_targets.csv')
    if t is None: print('ln: no target file yet - skipped'); return
    tm = t.month.max(); meta = _meta()
    asof = max(meta.get('gia_sales_asof', ''), meta.get('perf_sales_asof', ''), max(meta.get('ln_day_asof', {}).values(), default='')[:16])
    month = asof[:7] or tm; pm = _pm(month)
    base = t[t.month == tm]; shops = sorted(set(base.shop))
    info = {r.shop: (r.name, TYPE.get(r.type, r.type)) for r in base.itertuples()}
    names = {}
    mp = _load('manpower.csv')
    if mp is not None: names.update({r.emp: r.name for r in mp.itertuples() if isinstance(r.name, str)})
    cur, dev, giad = _block(month, shops, int(asof[8:10]) if asof else 1, names)
    prev, _, _ = _block(pm, shops, calendar.monthrange(*map(int, pm.split('-')))[1], names)
    mon = _monitor(month, shops, names)
    xt = _xtargets(shops)
    used = {r[2] for r in mon['ss']} | {r[4] for r in mon['tl'] if r[4]} | {r[2] for r in mon['fc'] if r[2]} | {e for v in mon['itg'].values() for e in v}
    used |= {r[1] for b in (cur, prev) for r in b['sdev'] + b['sgia'] + b['spre'] + b['spost'] + b['stol']} | {r[1] for b in (cur, prev) for r in b['flines'] if r[1]}
    # staff roster (HR headcount, Nami 3 Dec 2026): Lower North staff of the page's shops + the role of anyone else on the page;
    # the Staff tab hides MP_HIDE roles (RM, Assist Sale, Retention Master, FRM, Rescue)
    ros = {}
    if mp is not None:
        mp = mp.fillna('')
        for r in mp.itertuples():
            if (r.area == LN_AREA and r.shop in shops) or r.emp in used: ros[r.emp] = [r.shop if r.shop in shops else '', r.role, 1 if r.area == LN_AREA and r.shop in shops else 0]
    used |= set(ros) | set((xt or {}).get('e', {}))
    data = {'asof': asof, 'forms_asof': meta.get('forms_asof', ''), 'forms_fetched': meta.get('forms_fetched', ''), 'months': [cur, prev], 'names': {e: names.get(e, '') for e in used},
            'shops': [{'c': c, 'name': info[c][0], 'type': info[c][1]} for c in sorted(shops, key=lambda c: (TYPE_ORDER.index(info[c][1]) if info[c][1] in TYPE_ORDER else 9, info[c][0]))]}
    data.update(mon)
    data.update({'mp': ros, 'mp_asof': meta.get('manpower_asof', ''), 'mp_hide': sorted(MP_HIDE)})
    data['xt'] = xt
    data['war'] = json.load(open(_p('ln_warroom.json'), encoding='utf-8')) if os.path.exists(_p('ln_warroom.json')) else None
    # War Room main battles (Nami 5 Dec 2026): Postpay / TOL area ranking (forms.py -> battle.update) + iPhone Game Plan (battle.iphone)
    try:
        import battle
        bt = json.load(open(_p('ln_battle.json'), encoding='utf-8')) if os.path.exists(_p('ln_battle.json')) else {}
        bt['iphone'] = battle.iphone()
        try: bt['gp'] = battle.gameplans()   # Game Plan by model, area ranking (Nami 10 Dec 2026)
        except Exception as e: print('ln: game plan skipped', repr(e)); bt['gp'] = []
        data['battle'] = bt
    except Exception as e: print('ln: battle skipped', repr(e)); data['battle'] = None
    # True Online installs (HQ "Pending Install TOL" file, forms.py -> tol_install.update), Nami 5 Dec 2026
    try:
        import tol_install; data['tins'] = tol_install.for_page(mon['y0'])
    except Exception as e: print('ln: tol installs skipped', repr(e)); data['tins'] = None
    # staff days off from Nami's schedule sheet (forms.py -> dayoff.update), Nami 6 Dec 2026: off staff leave the No Sale lists
    try:
        import dayoff; data['dayoff'] = dayoff.for_page(mon['y0'])
    except Exception as e: print('ln: days off skipped', repr(e)); data['dayoff'] = None
    # staff status from HQ's monthly manpower report (Nami 9 Dec 2026, mpstatus.py): leave / resigned / not started yet = days off
    # (the schedule sheet's own code wins on a day it has); people who resigned before this month leave the roster; a tag per person
    data['mps'] = None
    try:
        import mpstatus; ms = mpstatus.for_page(mon['y0'], [pm, month], list(ros))
        if ms:
            for e in ms['gone']: ros.pop(e, None)
            do = data['dayoff'] or {'asof': '', 'types': {}, 'off': {}, 'staff': {}}
            for k, o in ms['off'].items():
                day = do['off'].setdefault(k, {})
                for e, c in o.items(): day.setdefault(e, c)
            for c, t in ms['types'].items(): do['types'].setdefault(c, t)
            data['dayoff'] = do
            data['mps'] = {'asof': ms['asof'], 'file': ms['file'], 'month': ms['month'], 'tag': {e: v for e, v in ms['tag'].items() if e in ros or e in ms['gone']}}
    except Exception as e: print('ln: manpower status skipped', repr(e))
    # PDT per staff vs Lower North / UPC I / UPC / Retail (Nami 5 Dec 2026, pdt.py)
    try:
        import pdt; data['pdt'] = pdt.build(month, shops)
    except Exception as e: print('ln: pdt skipped', repr(e)); data['pdt'] = None
    try: data['ptg'] = _sub_targets([pm, month], shops)
    except Exception as e: print('ln: sub targets skipped', repr(e)); data['ptg'] = None
    # the LINE summary / One Page / Tracking buttons on the new page reuse the earlier page's month blocks (only the keys they read)
    data['m1'] = [{k: b.get(k) for k in ('month', 'dim', 'last', 'tg', 'dev', 'gia', 'pre', 'post', 'tol', 'models', 'flines', 'has_forms')} for b in (cur, prev)]
    try: data['stk'] = _stock_view(mon['y0'], asof[:10] or month + '-01', shops)
    except Exception as e: print('ln: stock view skipped', repr(e)); data['stk'] = None
    os.makedirs(OUT, exist_ok=True)
    json.dump(data, open(os.path.join(OUT, 'ln_data.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'ln: built {month} as of {asof}: {len(shops)} shops · Device MTD {dev.n.sum():,.0f} ({dev.q.sum():,.0f} units) · GIA MTD {giad.n.sum():,.0f} · '
          f'target {"Device" if cur["has_tdev"] else "-"}/{"GIA" if cur["has_tgia"] else "-"} · model detail {"yes" if cur["models"] else "no"}')

if __name__ == '__main__':
    import sys
    if len(sys.argv) > 2 and sys.argv[1] == '--warroom': merge_warroom(sys.argv[2])
    if len(sys.argv) > 2 and sys.argv[1] == '--split': merge_split(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
