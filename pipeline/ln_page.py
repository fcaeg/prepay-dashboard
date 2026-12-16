"""Builds the Lower North pages from out/ln_data.json:
  ln/index.html    = Lower North Sale Monitoring (pipeline/ln_monitor.html, Nami 2 Dec 2026)
  ln/v1/index.html = redirect to ln/ (the earlier page's LINE summary, One Page and Tracking are buttons on the new page)"""
import datetime, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

def main():
    sys.path.insert(0, HERE); import ln; ln.build()  # always rebuild from pipeline/state (out/ is not in git)
    fp = os.path.join(HERE, 'out', 'ln_data.json')
    if not os.path.exists(fp): print('ln page: no data'); return
    full = json.load(open(fp, encoding='utf-8'))
    new_keys = ('y0', 'ds', 'ss', 'tgm', 'itg', 'tl', 'split', 'psrc', 'stk', 'fc', 'war', 'm1', 'mp', 'mp_asof', 'mp_hide', 'xt', 'battle', 'tins', 'pdt', 'ptg', 'dayoff', 'mps')
    common = {k: full[k] for k in ('asof', 'forms_asof', 'forms_fetched', 'names', 'shops') if k in full}
    pages = [('ln_monitor.html', 'ln', {**common, **{k: full[k] for k in new_keys}})]
    # Tracking เครื่อง 10,000–20,000 on the War Room tab (Nami 10 Dec 2026): model RRP for the price band + HQ loan files per staff
    try: pages[0][2]['rrp'] = rrp_models()
    except Exception as e: print('ln rrp: WARNING', repr(e)); pages[0][2]['rrp'] = None
    # True Online per salesperson from HQ Self Refresh for the Staff tab Connect buckets (Nami 14 Dec 2026)
    try: pages[0][2]['tolsr'] = tol_staff()
    except Exception as e: print('ln tolsr: WARNING', repr(e)); pages[0][2]['tolsr'] = None
    try:
        import loan; pages[0][2]['loan'] = loan.for_page(full.get('shops') or [])
    except Exception as e: print('ln loan: WARNING', repr(e)); pages[0][2]['loan'] = None
    now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
    for tpl, d, data in pages:
        js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        html = open(os.path.join(HERE, tpl), encoding='utf-8').read().replace('__DATA__', js, 1) \
            .replace('__BUILT__', f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.', 1)
        os.makedirs(os.path.join(ROOT, d), exist_ok=True); out = os.path.join(ROOT, d, 'index.html')
        open(out, 'w', encoding='utf-8').write(html); print(out, os.path.getsize(out))
    # roster for the LINE bot aeg work + บริการเสริม views (Nami 10 Dec 2026): shops + staff by Manpower file -> ln/roster.json
    try: roster(full)
    except Exception as e: print('roster: WARNING', repr(e))
    # Lower North Summary (ln/summary/, Nami 8 Dec 2026): analysis + one tab per product, behind a password
    try: summary(full, now)
    except Exception as e: print('summary page: WARNING', repr(e))
    # Reconcile page (ln/recon/): Self Refresh Device / Prepaid (HQ) vs the dashboards' TSM numbers (Nami 5 Dec 2026)
    try:
        import selfrefresh; selfrefresh.build()
        rp = os.path.join(HERE, 'out', 'recon_data.json')
        if os.path.exists(rp):
            js = open(rp, encoding='utf-8').read().replace('</', '<\\/')
            html = open(os.path.join(HERE, 'ln_recon.html'), encoding='utf-8').read().replace('__DATA__', js, 1) \
                .replace('__BUILT__', f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.', 1)
            d = os.path.join(ROOT, 'ln', 'recon'); os.makedirs(d, exist_ok=True)
            open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(html)
            import shutil; shutil.copy(os.path.join(HERE, 'out', 'recon_detail.json'), os.path.join(d, 'detail.json'))
            print(os.path.join(d, 'index.html'), os.path.getsize(os.path.join(d, 'index.html')))
    except Exception as e: print('recon page: WARNING', repr(e))
    # the earlier page (ln/v1/) is retired: its LINE summary / One Page / Tracking are buttons on the new page (Nami 2 Dec 2026)
    v1 = os.path.join(ROOT, 'ln', 'v1'); os.makedirs(v1, exist_ok=True)
    open(os.path.join(v1, 'index.html'), 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><title>Lower North Sale Monitoring</title>'
        '<meta http-equiv="refresh" content="0; url=../"><a href="../">Lower North Sale Monitoring</a>')

def roster(full):
    """ln/roster.json = {asof, file, month, shops: [{c, name, type, staff: [[emp id, name, role, tag]]}]} from DATA.mp / names / shops.
    Read by the LINE bot (Apps Script, cached) to know each shop's staff, and returned to the บริการเสริม views."""
    mp, names, mps = full.get('mp') or {}, full.get('names') or {}, full.get('mps') or {}
    tags = mps.get('tag') or {}
    shops = [{'c': s['c'], 'name': s['name'], 'type': s.get('type', ''), 'staff': []} for s in full.get('shops') or []]
    by = {s['c']: s for s in shops}
    for emp, v in sorted(mp.items()):
        if not isinstance(v, (list, tuple)) or not v or v[0] not in by: continue
        by[v[0]]['staff'].append([emp, names.get(emp, ''), v[1] if len(v) > 1 else '', (tags.get(emp) or [''])[0]])
    out = {'asof': mps.get('asof'), 'file': mps.get('file'), 'month': mps.get('month'), 'shops': shops}
    fp = os.path.join(ROOT, 'ln', 'roster.json'); os.makedirs(os.path.dirname(fp), exist_ok=True)
    json.dump(out, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(fp, sum(len(s['staff']) for s in shops), 'staff')

# ---------- Lower North Summary: the page's data is gzipped and, when the GitHub secret LN_SUMMARY_PW is set, encrypted with it
# (AES-GCM, key = PBKDF2-SHA256 of the password), so only someone with the password can read it. Without the secret the data is only
# gzipped and the page checks the password against PW_HASH (sha256 of 'ln-summary:' + password): a screen in front of the page, not protection.
PW_SALT = 'ln-summary:'
PW_HASH = 'a8d48722f0fc363589fa46b39ff17c6675589453a0843a9148581df1d964143b'
SUM_KEYS = ('y0', 'asof', 'shops', 'names', 'ds', 'ss', 'tgm', 'itg', 'split', 'mp', 'mp_hide', 'mp_asof', 'pdt', 'fc', 'dayoff', 'mps')

SR_UPC1 = {'Central Northeast', 'Lower North', 'Lower Northeast', 'Upper North', 'Upper Northeast'}
SR_BUNDLE = ('POSTPAID NEW', 'POSTPAID MIGRATE', 'POSTPAID MNP', 'POSTPAID P2P', 'POST NEW')

def sr_bundle(shops=()):
    """Self Refresh Device (state/sr_dev.csv.gz, WW shops, all areas): device units by CONVERSION per scope and day, so the
    Summary page compares Device Bundle (device sold with a new Postpay line) with other areas on one data source (Nami, 8 Dec 2026).
    -> {asof, d: {scope: [[day of year, device units, bundle units, postpaid-existing units], ...]}}; scope LN / UPC I / UPC / Retail"""
    import pandas as pd
    st = os.path.join(HERE, 'state')
    f, fs = os.path.join(st, 'sr_dev.csv.gz'), os.path.join(st, 'sr_shops.csv')
    if not (os.path.exists(f) and os.path.exists(fs)): return None
    d = pd.read_csv(f, dtype={'shop': str}, usecols=['day', 'shop', 'conv', 'q'])
    d = d.merge(pd.read_csv(fs, dtype=str)[['shop', 'area']], on='shop', how='left')
    d['area'] = d.area.fillna('')
    dt = pd.to_datetime(d.day); y0 = int(dt.dt.year.max()); d = d[dt.dt.year == y0]; dt = dt[dt.dt.year == y0]
    d['k'] = dt.dt.dayofyear
    d['b'] = d.q.where(d.conv.isin(SR_BUNDLE), 0); d['x'] = d.q.where(d.conv == 'POSTPAID EXISTING', 0)
    # Bundle = Self Refresh Postpaid lines with GP_SKU in Nami's Postpay filter and CONVERSION = DEVICE BUNDLING (perf.merge_raw);
    # before that file is processed, fall back to the device file's CONVERSION
    fb, src, emp, asof = os.path.join(st, 'sr_post_bundle.csv.gz'), 'dev', {}, str(d.day.max())
    if os.path.exists(fb):
        b = pd.read_csv(fb, dtype={'shop': str, 'emp': str, 'area': str}, keep_default_na=False)
        b = b[b.month.str[:4] == str(y0)]
        if len(b):
            src = 'post'; asof = min(asof, (b.month + '-' + b.day.astype(str).str.zfill(2)).max()); b['k'] = pd.to_datetime(b.month + '-' + b.day.astype(str).str.zfill(2)).dt.dayofyear
            sa = dict(zip(*[pd.read_csv(fs, dtype=str)[c] for c in ('shop', 'area')]))
            b['area'] = [a or sa.get(sh, '') for a, sh in zip(b.area, b.shop)]
            d['b'] = 0
            d = pd.concat([d, pd.DataFrame({'day': '', 'shop': b.shop, 'conv': '', 'q': 0, 'area': b.area, 'k': b.k, 'b': b.q, 'x': 0})], ignore_index=True)
            for (e, k), q in b[b.shop.isin(set(shops)) & (b.emp != '')].groupby(['emp', 'k']).q.sum().items(): emp.setdefault(e, []).append([int(k), round(q)])
    scopes = {'LN': d.area == 'Lower North', 'UPC I': d.area.isin(SR_UPC1), 'UPC': (d.area != '') & ~d.area.str.startswith('BMA'), 'Retail': d.area != ''}
    out = {}
    for sc, m in scopes.items():
        g = d[m].groupby('k')[['q', 'b', 'x']].sum()
        out[sc] = [[int(k), round(r.q), round(r.b), round(r.x)] for k, r in g.iterrows()]
    ln = d[d.shop.isin(set(shops))].groupby(['shop', 'k'])[['q', 'b', 'x']].sum()  # page shops: LN Bundle/Device per shop (Nami: HQ file over forms)
    per = {}
    for (sh, k), r in ln.iterrows(): per.setdefault(sh, []).append([int(k), round(r.q), round(r.b), round(r.x)])
    return {'y0': y0, 'asof': asof, 'src': src, 'd': out, 's': per, 'e': emp}

def upc_models():
    """Device units per model per day in UPC shops (HR roster area 'UPC - ...', same heads as pdt.py's UPC scope), from HQ Self Refresh
    (has the model, no salesperson), this month and last. Model names follow perf_items so they match the TSM lines (Nami 8 Dec 2026).
    -> {asof, d: [[day of year, model, units, net, SR brand], ...]}"""
    import pandas as pd, pdt
    st = os.path.join(HERE, 'state'); f, fi = os.path.join(st, 'sr_dev.csv.gz'), os.path.join(st, 'perf_items.csv')
    m = pdt.roster()
    if m is None or not os.path.exists(f): return None
    upc = set(m[m.area.str.startswith('UPC -')].shop) - {''}
    d = pd.read_csv(f, dtype={'shop': str, 'mat': str}, usecols=['day', 'shop', 'brand', 'model', 'mat', 'q', 'n'])
    d = d[d.shop.isin(upc)]
    if not len(d): return None
    last = d.day.max(); y, mo = int(last[:4]), int(last[5:7]); first = f'{y - (mo == 1)}-{(mo - 2) % 12 + 1:02d}-01'
    d = d[(d.day >= first) & (d.day.str[:4] == last[:4])].copy()
    names = dict(zip(*[pd.read_csv(fi, dtype=str)[c] for c in ('code', 'model')])) if os.path.exists(fi) else {}
    d['m'] = [names.get(c) or md for c, md in zip(d.mat, d.model)]
    d['k'] = pd.to_datetime(d.day).dt.dayofyear
    d['brand'] = d.brand.fillna('')
    g = d.groupby(['k', 'm', 'brand'])[['q', 'n']].sum()  # brand: the page's Brand buttons filter UPC too (Nami 8 Dec 2026)
    return {'asof': last, 'd': [[int(k), mm, round(r.q), round(r.n), b] for (k, mm, b), r in g.iterrows() if r.q]}

def rrp_models():
    """Device RRP per model (Nami 9 Dec 2026 "ตามค่าเฉลี่ยราคา RRP"): HQ Self Refresh gross amount ÷ units, all channels, the last
    two months; model names follow perf_items like the TSM lines. -> {asof, m: {model: rrp}}"""
    import pandas as pd
    st = os.path.join(HERE, 'state'); f, fi = os.path.join(st, 'sr_dev.csv.gz'), os.path.join(st, 'perf_items.csv')
    if not os.path.exists(f): return None
    d = pd.read_csv(f, dtype={'mat': str}, usecols=['day', 'model', 'mat', 'q', 'a'])
    last = d.day.max(); y, mo = int(last[:4]), int(last[5:7]); first = f'{y - (mo == 1)}-{(mo - 2) % 12 + 1:02d}-01'
    d = d[(d.day >= first) & (d.q > 0) & (d.a > 0)].copy()
    names = dict(zip(*[pd.read_csv(fi, dtype=str)[c] for c in ('code', 'model')])) if os.path.exists(fi) else {}
    d['m'] = [names.get(c) or md for c, md in zip(d.mat, d.model)]
    g = d.groupby('m')[['q', 'a']].sum()
    return {'asof': last, 'm': {m: round(r.a / r.q) for m, r in g.iterrows() if r.q >= 1}}

def pb_rrp():
    """Power Bank RRP per model for the Power Bank Monitor board (Nami 16 Dec 2026). The GIA files carry no list price, so RRP = the
    highest unit price (Net ÷ QTY) that carries at least 5% of the model's units, every WW shop, the last two months (lower prices are
    promotions). Model names follow ln._gmodel like the GIA lines of the page. -> {asof, m: {model: [rrp, avg net, units]}}"""
    import glob, pandas as pd, ln
    st = os.path.join(HERE, 'state'); fs = sorted(glob.glob(os.path.join(st, 'gia_sales_20??-??.csv.gz')))[-2:]
    if not fs: return None
    d = pd.concat([pd.read_csv(f, dtype=str, usecols=['BILL_DATE', 'PRODUCT_CODE', 'DESCRIPTION', 'QTY', 'NET_AMOUNT']) for f in fs])
    d['q'] = pd.to_numeric(d.QTY, errors='coerce').fillna(0); d['n'] = pd.to_numeric(d.NET_AMOUNT, errors='coerce').fillna(0)
    d = d[(d.q > 0) & (d.n > 0)]
    keys = d[['PRODUCT_CODE', 'DESCRIPTION']].drop_duplicates()
    ty = {(c, x): ln._gcls(c, x)[1] for c, x in keys.itertuples(index=False)}
    d = d[[ty[(c, x)] == 'POWERBANK' for c, x in zip(d.PRODUCT_CODE, d.DESCRIPTION)]].copy()
    if not len(d): return None
    d['m'] = [ln._gmodel(c, x) for c, x in zip(d.PRODUCT_CODE, d.DESCRIPTION)]
    d['u'] = (d.n / d.q).round()
    out = {}
    for m, g in d.groupby('m'):
        q = g.q.sum(); pu = g.groupby('u').q.sum()
        ok = pu[pu >= max(1, 0.05 * q)]
        out[m] = [int((ok if len(ok) else pu).index.max()), round(g.n.sum() / q), int(q)]
    asof = pd.to_datetime(d.BILL_DATE, errors='coerce').max()
    return {'asof': asof.strftime('%Y-%m-%d') if pd.notna(asof) else None, 'm': out}

def tol_staff():
    """True Online (Connect) per salesperson per day, latest month, HQ Self Refresh: state/sr_tol_emp.csv.gz (TrueOnline Rawdata SALE_ID,
    perf.merge_raw), else the All Product file's TRUEONLINE sheet (state/perf_allprod.csv) when that is newer.
    SIM_STATUS Suspend / Terminate not counted. -> {month, asof, src, e: {emp: [[day of year, qty], ...]}, s: {emp: shop}}"""
    import pandas as pd
    st = os.path.join(HERE, 'state'); cands = []
    f = os.path.join(st, 'sr_tol_emp.csv.gz')
    if os.path.exists(f): cands.append(('raw', pd.read_csv(f, dtype=str, keep_default_na=False)))
    f = os.path.join(st, 'perf_allprod.csv')
    if os.path.exists(f):
        a = pd.read_csv(f, dtype=str, keep_default_na=False)
        a = a[(a['product'] == 'True Online') & ~a.sim_status.str.upper().str.contains('SUSPEND|TERMINATE')]
        cands.append(('allprod', a[['month', 'day', 'shop', 'emp', 'q']]))
    best = None
    for src, d in cands:
        if not len(d): continue
        d = d.copy(); d['q'] = pd.to_numeric(d.q, errors='coerce').fillna(0)
        d['date'] = d.month + '-' + d.day.astype(int).map('{:02d}'.format)
        last = d.date.max()
        if best is None or last > best[2]: best = (src, d, last)
    if best is None: return None
    src, d, last = best
    d = d[(d.month == last[:7]) & (d.emp != '')]
    d['k'] = pd.to_datetime(d.date).dt.dayofyear
    g = d.groupby(['emp', 'k']).q.sum(); e = {}
    for (emp, k), q in g.items():
        if q: e.setdefault(emp, []).append([int(k), round(float(q), 2)])
    shop = d.groupby('emp').shop.agg(lambda x: x.value_counts().index[0]).to_dict()
    return {'month': last[:7], 'asof': last, 'src': src, 'e': e, 's': shop}

def summary(full, now):
    import base64, gzip, hashlib
    data = {k: full.get(k) for k in SUM_KEYS}
    data['built'] = f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.'
    data['tl'] = [r for r in full.get('tl') or [] if r[2] == 'P' and len(r) > 8]  # Postpay form lines: เบอร์มงคล / Device Bundling types
    # Device sales lines for the Brand / model picker (Nami 8 Dec 2026): [k, '', 'D', shop, emp, name, qty, net, None, None, brand, 'BRAND|MODEL']
    # + [GIA qty, GIA net] sold with the Device (Nami 15 Dec 2026: GIA Attach Rate)
    data['tl'] += [[r[0], '', 'D', r[3], r[4], '', r[6], r[7], None, None, r[10], r[11], *(r[12:14] if len(r) > 13 else [0, 0])] for r in full.get('tl') or [] if r[2] == 'D' and len(r) > 11]
    # GIA / Prepaid / True Online lines for each staff member's strong and weak items in Analysis (Nami 8 Dec 2026)
    # + [model, 1 = sold with a Device] (Nami 15 Dec 2026: GIA down to the model + Attach Rate)
    data['tl'] += [[r[0], '', 'G', r[3], r[4], '', r[6], r[7], None, None, r[10], r[11], *(r[12:14] if len(r) > 13 else ['', 0])] for r in full.get('tl') or [] if r[2] == 'G' and len(r) > 11]
    data['tl'] += [[r[0], '', 'R', r[3], r[4], r[5], r[6], r[7]] for r in full.get('tl') or [] if r[2] == 'R']
    data['tl'] += [[r[0], '', 'T', r[3], r[4], '', r[6], r[7], '', r[9] if len(r) > 9 else ''] for r in full.get('tl') or [] if r[2] == 'T']
    # HQ monthly targets by Device brand / GIA type per shop for the Analysis by-product table (Nami 8 Dec 2026)
    data['ptg'] = {m: {sh: {k: v for k, v in o.items() if k in ('D', 'Dm', 'Gt')} for sh, o in by.items()} for m, by in (full.get('ptg') or {}).items()}
    try: data['rrp'] = rrp_models()
    except Exception as e: print('summary rrp: WARNING', repr(e)); data['rrp'] = None
    try: data['pbr'] = pb_rrp()  # Power Bank Monitor Sale 16–31 Dec 2026 (Nami): RRP per Power Bank model
    except Exception as e: print('summary pbr: WARNING', repr(e)); data['pbr'] = None
    try: data['upm'] = upc_models()  # UPC top Device models for Analysis (Nami 8 Dec 2026)
    except Exception as e: print('summary upm: WARNING', repr(e)); data['upm'] = None
    try:
        import loan; data['loan'] = loan.for_page(full.get('shops') or [])  # สินเชื่อ 4 types per shop / staff (Nami 9 Dec 2026)
    except Exception as e: print('summary loan: WARNING', repr(e)); data['loan'] = None
    try:
        import tradein; data['tin'] = tradein.for_page(full.get('shops') or [])  # Trade-in per shop / staff (Nami 9 Dec 2026)
    except Exception as e: print('summary tradein: WARNING', repr(e)); data['tin'] = None
    data['srb'] = sr_bundle([s['c'] for s in full.get('shops') or []])
    stk = full.get('stk') or {}
    # every Device / GIA stock row with stock or 28-day sales (Nami 8 Dec 2026: transfers between shops and the HQ order plan work per Matcode)
    data['stk'] = {'asof': stk.get('asof'), 'items': [r for r in stk.get('items') or [] if r[1] in ('D', 'G') and (r[4] > 0 or (r[5] or 0) > 0)]} if stk else None
    raw = gzip.compress(json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), mtime=0)
    pw = os.environ.get('LN_SUMMARY_PW', '').strip()
    payload = None
    if pw and hashlib.sha256((PW_SALT + pw).encode()).hexdigest() == PW_HASH:
        try:
            from cryptography.hazmat.primitives.ciphers.aead import AESGCM
            salt, iv, it = os.urandom(16), os.urandom(12), 210000
            key = hashlib.pbkdf2_hmac('sha256', pw.encode(), salt, it, 32)
            b = lambda x: base64.b64encode(x).decode()
            payload = {'enc': 1, 'it': it, 'salt': b(salt), 'iv': b(iv), 'ct': b(AESGCM(key).encrypt(iv, raw, None))}
        except ImportError: print('summary page: cryptography not installed - password check only')
    elif pw: print('summary page: LN_SUMMARY_PW does not match PW_HASH - password check only')
    if payload is None: payload = {'enc': 0, 'salt': PW_SALT, 'h': PW_HASH, 'd': base64.b64encode(raw).decode()}
    html = open(os.path.join(HERE, 'ln_summary.html'), encoding='utf-8').read().replace('__PAYLOAD__', json.dumps(payload), 1) \
        .replace('__BUILT__', data['built'], 1)
    d = os.path.join(ROOT, 'ln', 'summary'); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(html)
    print(os.path.join(d, 'index.html'), os.path.getsize(os.path.join(d, 'index.html')), 'encrypted' if payload['enc'] else 'password check only')

if __name__ == '__main__': main()
