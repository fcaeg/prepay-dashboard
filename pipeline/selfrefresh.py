"""Self Refresh Device / Prepaid Rawdata (HQ central system, whole year) -> reconcile with the dashboards (Nami, 5 Dec 2026).

Files (Drive inbox, zip of one xlsx, sheet Rawdata, one row per sale (Device) / per shop x day x SIM (Prepaid)):
  '3.Self Refresh Device Rawdata This year <...> for DB'   ~620k rows x 79 columns, all channels
  '3.Self Refresh Prepaid Rawdata This year <yyyy>'        ~770k rows x 50 columns, all channels (7-Eleven, airports ...)
Only WW shops (WW_FLAG 'WW') are kept, summed per day x shop x model / SIM type. Months in a file replace the stored months.
  merge_device(xlsx)  -> state/sr_dev.csv.gz   day, shop, brand, model, mat, conv, tier, q, a, n   (a = AMOUNT, n = NET_AMOUNT)
  merge_prepaid(xlsx) -> state/sr_pre.csv.gz   day, shop, gtype, seg, status, mat, price, q, n
  shop list           -> state/sr_shops.csv    shop, name, area, channel
  build()             -> out/recon_data.json (ln_page.py makes ln/recon/: Self Refresh vs the dashboards' numbers)
Dashboard side (TSM daily_sales, what every page shows):
  Prepay        sim_<m>.csv.gz   Payment +1 / CreditNote -1 (same as Prepay Dashboard, Shop Performance, Lower North)
  Device        nat_dev_<m> (all WW shops, from 1 Dec 2026) else ln_dev_<m> (Lower North shops)
  Device Vivo   vivo_sales_<m>   (Vivo Dashboard)
  Postpay / TOL HQ form responses: ln_forms_<m> (Lower North page: closed, a number once) + nat_forms_<m> (other WW shops)
MoM / WoW (Nami 14 Dec 2026): the page sums the day rows (data['d']) - MTD through each product's as-of vs the same days of the previous month,
and the as-of week (Mon..as-of) vs the same days of the week before.
The files have no salesperson column, so they reconcile shops / days / models, not staff.
Reading: python-calamine when installed (fast), else openpyxl read-only.
"""
import glob, json, os, re
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ST = os.path.join(HERE, 'state'); OUT = os.path.join(HERE, 'out')
FMT = '%m/%d/%Y %I:%M:%S %p'
UPC1 = {'Central Northeast', 'Lower North', 'Lower Northeast', 'Upper North', 'Upper Northeast'}

def _p(n): return os.path.join(ST, n)
def _load(n): return pd.read_csv(_p(n), dtype=str, keep_default_na=False, na_values=['']) if os.path.exists(_p(n)) else None
def _meta(): return json.load(open(_p('meta.json'))) if os.path.exists(_p('meta.json')) else {}
def _num(s): return pd.to_numeric(s, errors='coerce').fillna(0)

def _rows(fp):
    """header + row iterator of sheet Rawdata"""
    try:
        from python_calamine import CalamineWorkbook
        wb = CalamineWorkbook.from_path(fp); name = 'Rawdata' if 'Rawdata' in wb.sheet_names else wb.sheet_names[-1]
        it = wb.get_sheet_by_name(name).iter_rows()
    except ImportError:
        import openpyxl
        wb = openpyxl.load_workbook(fp, read_only=True); ws = wb['Rawdata'] if 'Rawdata' in wb.sheetnames else wb.worksheets[-1]
        it = ws.iter_rows(values_only=True)
    h = [str(x).strip() for x in next(it)]
    return h, it

def _s(v):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): v = int(v)
    return str(v).strip()

def _f(v):
    try: return float(v or 0)
    except (TypeError, ValueError): return 0.0

def _read(fp, cols, label):
    """keep WW rows; returns (DataFrame of the named columns + 'day', months in the file, data as-of)"""
    h, it = _rows(fp); miss = [c for c in cols + ['BM', 'DAY', 'SHOP_CODE', 'WW_FLAG'] if c not in h]
    if miss: raise ValueError(f'{label}: missing columns {miss}')
    ix = {c: h.index(c) for c in set(cols + ['BM', 'DAY', 'SHOP_CODE', 'SHOP_NAME', 'AREA', 'CHANNEL', 'WW_FLAG', 'DATA_ASOF_DATE']) if c in h}
    iw, ibm, iday, ish = ix['WW_FLAG'], ix['BM'], ix['DAY'], ix['SHOP_CODE']
    rows, months, shops, asof, n = [], set(), {}, '', 0
    for r in it:
        n += 1
        bm = _s(r[ibm])
        if len(bm) != 6: continue
        months.add(f'{bm[:4]}-{bm[4:]}')
        if _s(r[iw]).upper() != 'WW': continue
        sh = _s(r[ish]); d = int(_f(r[iday]))
        if not sh or not d: continue
        if sh not in shops: shops[sh] = (_s(r[ix['SHOP_NAME']]) if 'SHOP_NAME' in ix else '', _s(r[ix['AREA']]) if 'AREA' in ix else '', _s(r[ix['CHANNEL']]) if 'CHANNEL' in ix else '')
        if 'DATA_ASOF_DATE' in ix: asof = max(asof, _s(r[ix['DATA_ASOF_DATE']])[:10])
        rows.append([f'{bm[:4]}-{bm[4:]}-{d:02d}', sh] + [r[ix[c]] for c in cols])
    print(f'selfrefresh: {label} {n} rows · WW {len(rows)} · months {sorted(months)} · as of {asof}')
    return pd.DataFrame(rows, columns=['day', 'shop'] + cols), months, shops, asof

def _store(df, months, name, keys):
    old = _load(name)
    if old is not None: df = pd.concat([old[~old.day.str[:7].isin(months)], df.astype(str)])
    df.sort_values(keys).to_csv(_p(name), index=False, compression='gzip')

def _shops(shops):
    old = _load('sr_shops.csv'); cur = {} if old is None else {r.shop: (r['name'], r.area, r.channel) for _, r in old.iterrows()}
    cur.update(shops)
    pd.DataFrame([(k,) + v for k, v in sorted(cur.items())], columns=['shop', 'name', 'area', 'channel']).to_csv(_p('sr_shops.csv'), index=False)

def _asof(k, v):
    m_ = _meta(); m_.setdefault('sr_asof', {})[k] = v; json.dump(m_, open(_p('meta.json'), 'w'), indent=1)

def merge_device(fp):
    cols = ['BRAND', 'MODEL', 'PRODUCT_CODE', 'CONVERSION', 'PRICE_TIER', 'QTY', 'AMOUNT', 'NET_AMOUNT']
    d, months, shops, asof = _read(fp, cols, 'Device')
    for c in ('QTY', 'AMOUNT', 'NET_AMOUNT'): d[c] = d[c].map(_f)
    for c in ('BRAND', 'MODEL', 'PRODUCT_CODE', 'CONVERSION', 'PRICE_TIER'): d[c] = d[c].map(_s)
    d = d.rename(columns={'BRAND': 'brand', 'MODEL': 'model', 'PRODUCT_CODE': 'mat', 'CONVERSION': 'conv', 'PRICE_TIER': 'tier', 'QTY': 'q', 'AMOUNT': 'a', 'NET_AMOUNT': 'n'})
    k = ['day', 'shop', 'brand', 'model', 'mat', 'conv', 'tier']
    d = d.groupby(k, as_index=False)[['q', 'a', 'n']].sum()
    for c in ('q', 'a', 'n'): d[c] = d[c].round(2)
    _store(d, months, 'sr_dev.csv.gz', k); _shops(shops); _asof('Device', asof)
    print(f'selfrefresh: Device WW units {int(d.q.sum())} · net {d.n.sum():,.0f}')

def merge_prepaid(fp):
    cols = ['GP_SIM_TYPE', 'SEGMENT_TYPE', 'SIM_STATUS', 'SIM_MAT_CODE', 'SIM_PRICE', 'QTY', 'NET_AMOUNT']
    d, months, shops, asof = _read(fp, cols, 'Prepaid')
    for c in ('QTY', 'NET_AMOUNT', 'SIM_PRICE'): d[c] = d[c].map(_f)
    for c in ('GP_SIM_TYPE', 'SEGMENT_TYPE', 'SIM_STATUS', 'SIM_MAT_CODE'): d[c] = d[c].map(_s)
    d['SIM_STATUS'] = d.SIM_STATUS.str.upper()
    d = d.rename(columns={'GP_SIM_TYPE': 'gtype', 'SEGMENT_TYPE': 'seg', 'SIM_STATUS': 'status', 'SIM_MAT_CODE': 'mat', 'SIM_PRICE': 'price', 'QTY': 'q', 'NET_AMOUNT': 'n'})
    k = ['day', 'shop', 'gtype', 'seg', 'status', 'mat', 'price']
    d = d.groupby(k, as_index=False)[['q', 'n']].sum()
    for c in ('q', 'n'): d[c] = d[c].round(2)
    _store(d, months, 'sr_pre.csv.gz', k); _shops(shops); _asof('Prepay', asof)
    print(f'selfrefresh: Prepaid WW SIMs {int(d.q.sum())} · net {d.n.sum():,.0f}')

# ---------- dashboard side (TSM) per day x shop ----------
def _tsm_lines(fn, vivo=False):
    s = _load(fn)
    if s is None or not len(s): return None
    bd = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce'); s = s[bd.notna()].copy(); s['day'] = bd[bd.notna()].dt.strftime('%Y-%m-%d')
    sign = s.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0) if 'ORDER_STATUS' in s else 1
    if fn.startswith('sim_'): s['q'] = sign
    elif vivo: s['q'] = sign * _num(s.QTY).clip(lower=1)
    else: s['q'] = _num(s.QTY)
    s['n'] = (sign if fn.startswith(('sim_', 'vivo_')) else 1) * _num(s.NET_AMOUNT)
    return s.rename(columns={'SHOP_CODE': 'shop'}).groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum()

def _tsm_device(m):
    out = []
    nd = _load(f'nat_dev_{m}.csv.gz'); ndays = set()
    if nd is not None and len(nd):
        nd['q'] = _num(nd.q); nd['n'] = _num(nd.n); ndays = set(nd.day); out.append(nd.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum())
    ld = _tsm_lines(f'ln_dev_{m}.csv.gz')
    if ld is not None: out.append(ld[~ld.day.isin(ndays)])
    return pd.concat(out) if out else None

def _sr_raw(name, perf_fn):
    """Self Refresh Postpay / True Online per day x shop: sr_post / sr_tol (all WW shops) else perf_post / perf_tol (Lower North shops)"""
    d = _load(name)
    if d is not None and len(d): d['q'] = _num(d.q); d['n'] = _num(d.n); return d
    a = _load(perf_fn)
    if a is None or not len(a): return None
    a = a[~a.sim_status.fillna('').str.upper().str.contains('SUSPEND|TERMINATE')].copy()  # Nami, 14 Nov 2026 (same as the Shop Performance page)
    a['day'] = a.month + '-' + _num(a.day).astype(int).map('{:02d}'.format); a['q'] = _num(a.q); a['n'] = _num(a.n)
    return a.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum()

def _tsm_forms(m, kind, ln):
    """dashboard Postpay / True Online = closed form sales: Lower North from ln_forms (what /ln/ shows), other WW shops from nat_forms"""
    out = []
    f = _load(f'ln_forms_{m}.csv.gz')
    if f is not None and len(f):
        f = f[(f.kind == kind) & (_num(f.closed) == 1) & (_num(f.dup) == 0)].copy()
        f['day'] = f.ts.str[:10]; f['q'] = 1.0; f['n'] = _num(f.rev)
        out.append(f.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum())
    g = _load(f'nat_forms_{m}.csv.gz')
    if g is not None and len(g):
        g = g[(g.kind == kind) & ~g.shop.isin(ln if out else set())].copy(); g['q'] = _num(g.q); g['n'] = _num(g.n)
        out.append(g.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum())
    return pd.concat(out) if out else None

def build():
    dev, pre = _load('sr_dev.csv.gz'), _load('sr_pre.csv.gz')
    post, tol = _sr_raw('sr_post.csv.gz', 'perf_post.csv'), _sr_raw('sr_tol.csv.gz', 'perf_tol.csv')
    if dev is None and pre is None and post is None and tol is None: print('selfrefresh: no data'); return
    sh = _load('sr_shops.csv'); sm = _load('shop_master.csv')
    area = {} if sm is None else dict(zip(sm.SHOP_CODE, sm.AREA)); names = {} if sm is None else dict(zip(sm.SHOP_CODE, sm.SHOP_NAME))
    if sh is not None:
        for r in sh.itertuples():
            area.setdefault(r.shop, r.area); names.setdefault(r.shop, r.name)
    ln = set(open(_p('ln_shops.txt')).read().split()) if os.path.exists(_p('ln_shops.txt')) else set()
    sr = {}
    if dev is not None:
        for c in ('q', 'a', 'n'): dev[c] = _num(dev[c])
        sr['D'] = dev.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum()
        v = dev[dev.brand.str.upper() == 'VIVO']; sr['V'] = v.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum()
    if pre is not None:
        for c in ('q', 'n', 'price'): pre[c] = _num(pre[c])
        sr['R'] = pre.groupby(['day', 'shop'], as_index=False)[['q', 'n']].sum()
    if post is not None: sr['P'] = post
    if tol is not None: sr['T'] = tol
    # Postpay / TOL from the LN-only fallback: scope buttons other than Lower North are off on the page
    lnonly = {k: not os.path.exists(_p(f)) for k, f in (('P', 'sr_post.csv.gz'), ('T', 'sr_tol.csv.gz'))}
    months = sorted({d[:7] for x in sr.values() for d in x.day})
    if months:  # through the current month: TSM days after the files' as-of show as 'not in Self Refresh yet'
        import datetime
        cm = datetime.date.today().strftime('%Y-%m')
        y, mo = map(int, months[0].split('-'))
        while f'{y}-{mo:02d}' <= cm:
            if f'{y}-{mo:02d}' not in months: months.append(f'{y}-{mo:02d}')
            y, mo = (y + 1, 1) if mo == 12 else (y, mo + 1)
        months = sorted(months)
    ds = {'D': [], 'V': [], 'R': [], 'P': [], 'T': []}
    for m in months:
        for k in ('P', 'T'):
            a = _tsm_forms(m, k, ln)
            if a is not None: ds[k].append(a)
        a = _tsm_device(m)
        if a is not None: ds['D'].append(a)
        a = _tsm_lines(f'vivo_sales_{m}.csv.gz', vivo=True)
        if a is not None: ds['V'].append(a)
        a = _tsm_lines(f'sim_{m}.csv.gz')
        if a is not None: ds['R'].append(a)
    ds = {k: pd.concat(v) if v else None for k, v in ds.items()}
    # a month with only a few stray lines (late credit notes, e.g. Vivo Mar-Oct 2026) is 'no data', not a real month
    for k, v in ds.items():
        if v is None: continue
        rows = v.groupby(v.day.str[:7]).size(); ok = set(rows[rows >= 50].index)
        ds[k] = v[v.day.str[:7].isin(ok)] if ok else None
    ww = set().union(*[set(x.shop) for x in sr.values()])
    sm_ww = set() if sm is None else set(sm[sm.WW_FLAG.fillna('').str.upper() == 'WW'].SHOP_CODE)
    ww |= sm_ww
    # dashboard months / days that exist per product (a month with no TSM file = no data, not zero)
    have = {k: sorted(set(v.day)) if v is not None else [] for k, v in ds.items()}
    ao = dict(_meta().get('sr_asof', {}))
    for k, v in (_meta().get('perf_raw_asof') or {}).items():
        if k in ('Postpay', 'True Online') and not ao.get(k): ao[k] = v
    data = {'asof': ao, 'lnonly': lnonly, 'months': months, 'have': {k: sorted({d[:7] for d in v}) for k, v in have.items()},
            'hdays': {k: v for k, v in have.items()}, 'shops': {}, 'm': {}, 'd': {}}
    for s in sorted(ww):
        data['shops'][s] = [names.get(s, ''), area.get(s, ''), 1 if s in ln else 0]
    # month x shop: [srq, srn, dq, dn] per product ; day x shop for Lower North shops + day totals per scope
    def piv(df, key):
        if df is None or not len(df): return {}
        df = df[df.shop.isin(ww)].copy(); df['k'] = df.day.str[:7] if key == 'm' else df.day
        g = df.groupby(['k', 'shop'])[['q', 'n']].sum()
        return {i: (round(float(r.q), 2), int(round(float(r.n)))) for i, r in g.iterrows()}
    scope = {s: ('LN' if v[2] else ('UPC I' if v[1] in UPC1 else 'X')) for s, v in data['shops'].items()}
    AK = {'R': 'Prepay', 'D': 'Device', 'V': 'Device', 'P': 'Postpay', 'T': 'True Online'}
    for p in ('D', 'V', 'R', 'P', 'T'):
        ao = data['asof'].get(AK[p], '')
        dp = ds.get(p); dp = dp[dp.day <= ao] if dp is not None and ao else dp  # month totals compare the same days (through the file's as-of)
        a, b = piv(sr.get(p), 'm'), piv(dp, 'm')
        mm = {}
        for (m, s) in set(a) | set(b):
            x, y = a.get((m, s), (0, 0)), b.get((m, s), (0, 0)); mm.setdefault(m, {})[s] = [x[0], x[1], y[0], y[1]]
        data['m'][p] = mm
        a, b = piv(sr.get(p), 'd'), piv(ds.get(p), 'd')
        dd = {}
        for (d, s) in set(a) | set(b):
            x, y = a.get((d, s), (0, 0)), b.get((d, s), (0, 0)); row = [x[0], x[1], y[0], y[1]]
            sc = scope.get(s, 'X'); m = d[:7]
            for k in ([s] if sc == 'LN' else []) + [sc, 'ALL'] + (['UPC I'] if sc == 'LN' else []):
                t = dd.setdefault(m, {}).setdefault(k, {}).setdefault(d, [0, 0, 0, 0])
                for i in range(4): t[i] += row[i]
        for m in dd:
            for k in dd[m]:
                for d in dd[m][k]: dd[m][k][d] = [round(v, 2) for v in dd[m][k][d]]
        data['d'][p] = dd
    # Lower North sales detail (Self Refresh lines, for the Excel download on the page)
    det = {}
    if dev is not None:
        x = dev[dev.shop.isin(ln)]
        det['D'] = {'cols': ['day', 'shop', 'brand', 'model', 'mat', 'conv', 'tier', 'q', 'a', 'n'], 'rows': x[['day', 'shop', 'brand', 'model', 'mat', 'conv', 'tier', 'q', 'a', 'n']].values.tolist()}
    if pre is not None:
        x = pre[pre.shop.isin(ln)]
        det['R'] = {'cols': ['day', 'shop', 'gtype', 'seg', 'status', 'mat', 'price', 'q', 'n'], 'rows': x[['day', 'shop', 'gtype', 'seg', 'status', 'mat', 'price', 'q', 'n']].values.tolist()}
    os.makedirs(OUT, exist_ok=True)
    json.dump(data, open(os.path.join(OUT, 'recon_data.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(det, open(os.path.join(OUT, 'recon_detail.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"selfrefresh: recon built · months {months[0] if months else '-'}..{months[-1] if months else '-'} · {len(ww)} WW shops")
