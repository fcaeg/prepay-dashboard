"""Prepay Dashboard pipeline.

Usage (from repo root):
  python3 -I pipeline/update.py [--sales FILE ...] [--stock FILE] [--target FILE ...] [--master FILE]

FILE may be .csv or .zip (a zip's CSV inside is used). Each run:
  * sales: SIM,PRE rows of the new file are ADDED to the state and de-duplicated on
           shop/order/bill/product/serial/status/amount/bill time (hashed), the same rule as the
           first build, so a month-to-date file can be re-sent every day without double counting
  * stock: the new stock file replaces the stock snapshot
  * target: a "Target_of_<Mon>_26*.xlsx" file is parsed and replaces that month's targets
  * master: replaces the product master (Master Prepaid.xlsx)
Then rebuilds pipeline/out/*.json + sales_daily.csv, and pipeline/build_page.py makes index.html.
"""
import argparse, glob, io, json, os, re, sys, zipfile
import pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vivo, perf, tecno, ln, battle, pdt, selfrefresh, dedupe
import gia

def _vivo(fn, *a):
    """Vivo Dashboard hooks never stop the Prepay update"""
    try: return fn(*a)
    except Exception as e: print('vivo: WARNING', fn.__name__, 'failed:', repr(e))

HERE = os.path.dirname(os.path.abspath(__file__))
ST = os.path.join(HERE, 'state'); OUT = os.path.join(HERE, 'out')
os.makedirs(ST, exist_ok=True); os.makedirs(OUT, exist_ok=True)
DEDUP = ['SHOP_CODE', 'ORDER_ID', 'BILL_NO', 'PRODUCT_CODE', 'SERIAL', 'ORDER_STATUS', 'NET_AMOUNT', 'BILL_DATE']
MON = {'Jan': 1, 'Feb': 2, 'Mar': 3, 'Apr': 4, 'May': 5, 'Jun': 6, 'Jul': 7, 'Aug': 8, 'Sep': 9, 'Oct': 10, 'Nov': 11, 'Dec': 12}

def read_csv_any(path):
    if path.lower().endswith('.zip'):
        z = zipfile.ZipFile(path); names = [n for n in z.namelist() if n.lower().endswith('.csv')]
        if not names: sys.exit('no CSV inside ' + path)
        raw = z.read(names[0]); label = names[0]
    else:
        raw = open(path, 'rb').read(); label = os.path.basename(path)
    for enc in ('utf-8-sig', 'cp874'):
        try: return pd.read_csv(io.BytesIO(raw), dtype=str, encoding=enc), label
        except UnicodeDecodeError: pass
    return pd.read_csv(io.BytesIO(raw), dtype=str, encoding='cp874', encoding_errors='replace'), label

KEEP = ['BILL_DATE', 'SHOP_CODE', 'PRODUCT_CODE', 'DESCRIPTION', 'PRICE', 'QTY', 'DISCOUNT_AMOUNT', 'NET_AMOUNT', 'ORDER_STATUS', 'SALE_CODE', 'SALE_NAME', 'COMPANY_NAME']

def sim_rows(s):
    """raw POS rows -> SIM,PRE rows with a hashed de-duplication key (bill / order / serial numbers are not kept)"""
    import hashlib
    p = s[s.DESCRIPTION.str.upper().str.startswith('SIM,PRE', na=False)].copy()
    p['key'] = p[DEDUP].fillna('').astype(str).agg('|'.join, axis=1).map(lambda x: hashlib.sha1(x.encode()).hexdigest()[:16])
    return p[['key'] + KEEP].drop_duplicates('key')

def sales_tables(p):
    """SIM,PRE rows (state) -> fact / staff / price tables"""
    p = p.copy()
    p['BD'] = pd.to_datetime(p.BILL_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce'); p = p[p.BD.notna()]
    p['sign'] = p.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0)
    p['units'] = p.sign; p['net'] = p.sign * p.NET_AMOUNT.astype(float)
    p['amount'] = p.sign * p.PRICE.astype(float) * p.QTY.astype(float).clip(lower=1); p['disc'] = p.sign * p.DISCOUNT_AMOUNT.astype(float)
    p['date'] = p.BD.dt.strftime('%Y-%m-%d'); p['emp'] = p.SALE_CODE.fillna('NA')
    fact = p.groupby(['date', 'SHOP_CODE', 'PRODUCT_CODE', 'emp'], as_index=False).agg(units=('units', 'sum'), amount=('amount', 'sum'), disc=('disc', 'sum'), net=('net', 'sum')) \
        .rename(columns={'SHOP_CODE': 'shop', 'PRODUCT_CODE': 'matcode'})
    for c in ['net', 'amount', 'disc']: fact[c] = fact[c].round(2)
    staff = p.groupby(['emp', 'SALE_NAME', 'SHOP_CODE'], as_index=False, dropna=False).size().rename(columns={'SALE_NAME': 'name', 'SHOP_CODE': 'shop', 'size': 'n'})
    price = p[p.sign == 1].groupby(['PRODUCT_CODE', 'PRICE'], as_index=False).size().rename(columns={'PRODUCT_CODE': 'matcode', 'PRICE': 'price', 'size': 'n'})
    names = p.groupby('PRODUCT_CODE', as_index=False).DESCRIPTION.first().rename(columns={'PRODUCT_CODE': 'matcode', 'DESCRIPTION': 'name'})
    return fact, staff, price, names, p.BD.max()

def load(name, **kw):
    fp = os.path.join(ST, name)
    return pd.read_csv(fp, dtype=str, keep_default_na=False, na_values=[''], **kw) if os.path.exists(fp) else None

def save(df, name): df.to_csv(os.path.join(ST, name), index=False, compression='gzip' if name.endswith('.gz') else None)

def _month(df):
    return pd.to_datetime(df.BILL_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce').dt.strftime('%Y-%m').fillna('unknown')

def load_sim():
    fs = sorted(glob.glob(os.path.join(ST, 'sim_*.csv.gz')))
    return pd.concat([load(os.path.basename(f)) for f in fs]) if fs else None

def save_sim(df, only=None):
    """one file per bill month, so a daily run only rewrites the months that changed"""
    for mo, g in df.groupby(_month(df)):
        if only is None or mo in only: save(g.sort_values(['BILL_DATE', 'key']), f'sim_{mo}.csv.gz')

WATCH_COLS = ['serial', 'list', 'area', 'shop_name', 'added', 'expiry', 'matcode', 'sloc', 'remark']
SOLD_COLS = ['serial', 'BILL_DATE', 'SHOP_CODE', 'PRODUCT_CODE', 'SALE_CODE', 'SALE_NAME', 'NET_AMOUNT', 'ORDER_STATUS', 'key']

def watch_hits(raw):
    """sales rows whose SERIAL is on a watch list (kept in full so the page can show who sold it, where and when)"""
    w = load('watch_serials.csv')
    if w is None or 'SERIAL' not in raw: return
    hit = raw[raw.SERIAL.astype(str).str.strip().isin(set(w.serial))].copy()
    if not len(hit): return
    import hashlib
    hit['key'] = hit[DEDUP].fillna('').astype(str).agg('|'.join, axis=1).map(lambda x: hashlib.sha1(x.encode()).hexdigest()[:16])
    hit['serial'] = hit.SERIAL.astype(str).str.strip()
    old = load('watch_sold.csv')
    new = hit[SOLD_COLS].astype(str)
    save(pd.concat([old, new]).drop_duplicates('key') if old is not None else new.drop_duplicates('key'), 'watch_sold.csv')
    print(f'watch: {len(hit)} sales rows of watched serials')

def add_watch(path, label):
    """watch list file: CSV/XLSX with a Serial column (Area / Shop Name optional)"""
    import datetime
    df = pd.read_excel(path, dtype=str) if path.lower().endswith(('.xlsx', '.xls')) else read_csv_any(path)[0]
    cols = {c.lower().replace(' ', '').replace('_', ''): c for c in df.columns}
    sc = next(cols[c] for c in cols if 'serial' in c)
    out = pd.DataFrame({'serial': df[sc].astype(str).str.strip().str.replace(r'\.0$', '', regex=True), 'list': label,
                        'area': df[cols['area']] if 'area' in cols else '', 'shop_name': df[cols['shopname']] if 'shopname' in cols else '',
                        'added': datetime.date.today().isoformat(), 'expiry': '', 'matcode': ''})
    out = out[out.serial.str.match(r'^\d{10,}$')]
    old = load('watch_serials.csv')
    if old is not None: out = pd.concat([old[~((old.list == label) & old.serial.isin(out.serial))], out])
    save(out.reindex(columns=WATCH_COLS), 'watch_serials.csv'); print(f'watch list "{label}": {len(out[out.list == label])} serials')

def load_snexpiry(path):
    """SN expiry snapshot from HQ -> replaces the watch lists (one list per expiry month + "ซิม New Lot").
    Two layouts: sheet "Detail" (header row 3: Serial number, Material, SLoc, อายุระบบ, Month/Year ที่หมดอายุ)
    or one sheet with header row 1 (Serial number, Material, Plnt, SLoc, Status, Expire Date dd/mm/yyyy).
    Kept: plant 0321, status Valid (not opened) or New Lot. Serials already sold stay (sold history)."""
    import datetime
    TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
    xl = pd.ExcelFile(path)
    if 'Detail' in xl.sheet_names:
        d = pd.read_excel(xl, 'Detail', header=2, dtype=str); d.columns = [str(c).strip() for c in d.columns]
        mo = d['Month/Year ที่หมดอายุ'].astype(str).str.strip(); d['nl'] = ~mo.str.match(r'^\d{2}/\d{4}$')
        def dt(v):
            try: return (pd.Timestamp('1899-12-30') + pd.Timedelta(days=float(v))).strftime('%Y-%m-%d')
            except Exception:
                t = pd.to_datetime(v, errors='coerce'); return '' if pd.isna(t) else t.strftime('%Y-%m-%d')
        d['exp'] = d['อายุระบบ'].map(dt)
    else:
        # header row: the row that holds "Serial number" (row 1, or row 3 in "Update_Exp_prepaid_sim_data" with a title on top)
        h0 = pd.read_excel(xl, 0, header=None, nrows=10, dtype=str)
        hr = next((i for i in range(len(h0)) if 'serial number' in [str(v).strip().lower() for v in h0.iloc[i]]), 0)
        d = pd.read_excel(xl, 0, header=hr, dtype=str); d.columns = [str(c).strip() for c in d.columns]
        st = d['Status'].fillna('').astype(str).str.split(':').str[0].str.strip()
        st = st.mask(st.isin(['', 'nan']), 'New Lot')        # blank status + "no valid" expiry = new lot, not in the system yet
        keep = st.isin(['Valid', 'New Lot']) & (d['Plnt'].astype(str).str.strip() == '0321' if 'Plnt' in d else True)
        print('sn expiry: status', st.value_counts().to_dict(), '-> kept', int(keep.sum()))
        d = d[keep].copy(); d['nl'] = st[keep] == 'New Lot'
        ex = d['Expire Date'].astype(str).str.strip()
        d['exp'] = pd.to_datetime(ex, format='%d/%m/%Y', errors='coerce').fillna(pd.to_datetime(ex.str[:10], format='%Y-%m-%d', errors='coerce')).dt.strftime('%Y-%m-%d').fillna('')
        d.loc[d.nl, 'exp'] = ''
    d['serial'] = d['Serial number'].astype(str).str.strip().str.replace(r'\.0$', '', regex=True); d = d[d.serial.str.match(r'^\d{10,}$')]
    lab = lambda r: 'ซิม New Lot' if r.nl else (f"ซิมหมดอายุ {TH[int(r.exp[5:7]) - 1]} {int(r.exp[:4]) + 543 - 2500}" if r.exp else 'ซิมไม่ระบุวันหมดอายุ')
    old = load('watch_serials.csv'); old = old.fillna('') if old is not None else pd.DataFrame(columns=WATCH_COLS)
    o = old.set_index('serial'); today = datetime.date.today().isoformat()
    new = pd.DataFrame({'serial': d.serial, 'list': [lab(r) for r in d.itertuples()], 'area': d['Area'].fillna('').astype(str).str.strip() if 'Area' in d else '',
                        'shop_name': (d['Shop Name'].fillna('').astype(str).str.strip() if 'Shop Name' in d else pd.Series('', index=d.index)).mask(lambda x: x.isin(['', 'nan']), 'SLoc ' + d['SLoc'].astype(str).str.strip()),
                        'added': d.serial.map(o['added'] if 'added' in o else {}).fillna(today), 'expiry': d['exp'], 'matcode': d['Material'].astype(str).str.strip()})
    # remark vs the previous round: serial not there before = new this round; another SLoc than before = moved shop
    new['sloc'] = d['SLoc'].astype(str).str.strip().values
    for c_ in ('sloc', 'remark'):
        if c_ not in old: old[c_] = ''
    o = old.drop_duplicates('serial').set_index('serial')
    m_ = re.search(r'(\d{1,2})[ _]([A-Za-z]{3})[a-z]*[ _](\d{4})', os.path.basename(str(path)))
    fd = f"{int(m_.group(1))} {TH[MON[m_.group(2).title()] - 1]} {int(m_.group(3)) + 543 - 2500}" if m_ and m_.group(2).title() in MON else today
    osl = new.serial.map(o['sloc']).fillna(''); _on = new.serial.map(o['shop_name']).fillna(''); osl = osl.mask(osl == '', _on.where(_on.str.startswith('SLoc '), '').str[5:])
    onm = new.serial.map(o['shop_name']).fillna('')
    new['remark'] = ''
    new.loc[~new.serial.isin(o.index), 'remark'] = f'เพิ่มใหม่รอบนี้ (ไฟล์ {fd})'
    mv = new.serial.isin(o.index) & (osl != '') & (osl != new.sloc)
    s2n = dict(zip(new.sloc, new.shop_name)) if 'Shop Name' in d else {}
    nm_ = lambda sl: (s2n[sl] + ' (SLoc ' + sl + ')') if s2n.get(sl, '').strip() and not s2n[sl].startswith('SLoc ') else 'SLoc ' + sl
    new.loc[mv, 'remark'] = ['ส่งถึงสาขาแล้ว (รอบก่อนอยู่ระหว่างขนส่ง)' if 'transit' in sl.lower() else 'ย้ายสาขา · เดิม ' + nm_(sl) for sl in osl[mv]]
    sold = load('watch_sold.csv'); sold = set(sold.serial) if sold is not None else set()
    rest = old[~old.serial.isin(set(new.serial)) & old.serial.isin(sold)]
    out = pd.concat([new, rest]).drop_duplicates('serial')
    save(out.reindex(columns=WATCH_COLS), 'watch_serials.csv')
    print(f'sn expiry: {len(new)} serials from file + {len(rest)} sold kept = {len(out)} ·', out.list.value_counts().sort_index().to_dict())

def merge_sales(paths):
    """new rows are added to the state; rows already there (same bill/order/product/serial/status/amount/time) are not counted twice"""
    meta = json.load(open(os.path.join(ST, 'meta.json'))) if os.path.exists(os.path.join(ST, 'meta.json')) else {}
    old = load_sim(); changed = set()
    for path in paths:
        raw, label = read_csv_any(path)
        watch_hits(raw); _vivo(vivo.add_sales, raw); _vivo(tecno.add_sales, raw); _vivo(gia.add_sales, raw); _vivo(perf.add_sales, raw); _vivo(ln.add_sales, raw); _vivo(battle.add_sales, raw); _vivo(battle.gp_add_sales, raw); _vivo(pdt.add_sales, raw)
        new = sim_rows(raw); n0 = 0 if old is None else len(old)
        add = dedupe.new_rows(new, old, 'sales')
        changed |= set(_month(add))
        old = new if old is None else pd.concat([old, add])
        bd = pd.to_datetime(new.BILL_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce')
        if bd.notna().any() and bd.max().strftime('%Y-%m-%d %H:%M') > meta.get('sales_asof', ''): meta['sales_asof'] = bd.max().strftime('%Y-%m-%d %H:%M')
        print(f'sales: {label}: {len(raw):,} rows, SIM PRE {len(new):,}, new to state {len(old) - n0:,}, bills {bd.min():%Y-%m-%d}..{bd.max():%Y-%m-%d %H:%M}')
    save_sim(old, changed)
    _cur = json.load(open(os.path.join(ST, 'meta.json'))) if os.path.exists(os.path.join(ST, 'meta.json')) else {}; json.dump({**_cur, **{k_: v_ for k_, v_ in meta.items() if not k_.startswith(('perf_', 'ln_', 'nat_dev_', 'vivo_', 'gia_', 'tecno_', 'mom2750_', 'war_iphone_', 'gp_'))}}, open(os.path.join(ST, 'meta.json'), 'w'), indent=1)  # keep vivo_* keys written by vivo.py

def merge_stock(path):
    st, label = read_csv_any(path)
    st['PN'] = st.PRODUCT_NAME.str.strip()
    k = st[st.PN.str.upper().str.startswith('SIM,PRE', na=False)][['SHOP_CODE', 'PRODUCT_CODE', 'PN', 'LOCATION_NAME', 'SERIAL', 'FIRST_UPDATE_DATE', 'FIRST_AGING']]
    save(k, 'stock.csv.gz')
    m = re.search(r'as of (\d{1,2}) (\w{3}) (\d{4})(?: Time (\d{1,2})[.:](\d{2}))?', label)
    meta = json.load(open(os.path.join(ST, 'meta.json'))) if os.path.exists(os.path.join(ST, 'meta.json')) else {}
    meta['stock_asof'] = f'{m.group(3)}-{MON[m.group(2)]:02d}-{int(m.group(1)):02d}' + (f' {int(m.group(4)):02d}:{m.group(5)}' if m and m.group(4) else '') if m else (os.environ.get('STOCK_ASOF') or meta.get('sales_asof', ''))
    meta['stock_file'] = label
    # stock history (shop x matcode qty per stock file) - used to estimate since when a shop has been out of a Matcode
    try:
        snap = k.groupby(['SHOP_CODE', 'PRODUCT_CODE']).size().reset_index(name='qty').rename(columns={'SHOP_CODE': 'shop', 'PRODUCT_CODE': 'matcode'}); snap.insert(0, 'asof', meta['stock_asof'])
        h = load('stock_hist.csv.gz'); h = pd.concat([h[h['asof'] != meta['stock_asof']], snap.astype(str)]) if h is not None else snap.astype(str)
        cut = (pd.Timestamp(meta['stock_asof'][:10]) - pd.Timedelta(days=180)).strftime('%Y-%m-%d'); save(h[h['asof'].str[:10] >= cut], 'stock_hist.csv.gz')
    except Exception as e: print('stock history skipped:', e)
    _vivo(vivo.set_stock, st, meta['stock_asof'])
    _vivo(tecno.set_stock, st, meta['stock_asof'])
    _vivo(perf.set_stock, st, meta['stock_asof'])
    _vivo(battle.gp_set_stock, st, meta['stock_asof'])
    _vivo(ln.add_stock, st, meta['stock_asof'])
    _cur = json.load(open(os.path.join(ST, 'meta.json'))) if os.path.exists(os.path.join(ST, 'meta.json')) else {}; json.dump({**_cur, **{k_: v_ for k_, v_ in meta.items() if not k_.startswith(('perf_', 'ln_', 'nat_dev_', 'vivo_', 'gia_', 'tecno_', 'mom2750_', 'gp_'))}}, open(os.path.join(ST, 'meta.json'), 'w'), indent=1)  # keep vivo_* keys written by vivo.py
    print(f'stock: {label}: {len(st):,} rows, SIM PRE {len(k):,}')

def merge_targets(paths):
    old = load('targets_all.csv')
    for fp in paths:
        mm = re.search(r'Target[_ ]of[_ ](\w{3})[_ ](\d{2})', os.path.basename(fp))
        if not mm: sys.exit('target file name must look like Target_of_Nov_26...xlsx: ' + fp)
        month = '20%s-%02d' % (mm.group(2), MON[mm.group(1)])
        td = pd.read_excel(fp, header=None, dtype=str)
        hr = next(i for i in range(len(td)) if str(td.iat[i, 1]).strip().upper() == 'CODE' or (td.iloc[i] == 'PRE').sum() >= 3)
        h = [str(v).strip() for v in td.iloc[hr].tolist()]; pc = [j for j, v in enumerate(h) if v == 'PRE']
        x = td.iloc[hr + 1:]; x = x[x[1].notna()]
        t = pd.DataFrame({'month': month, 'shop': x[1].str.strip(), 'name': x[2].str.strip(), 'region': x[3].str.strip().str.replace('Regional Management ', '', regex=False),
                          'type': x[4], 'province': x[5], 'dm': x[6], 'target_units': pd.to_numeric(x[pc[0]], errors='coerce'), 'target_net': pd.to_numeric(x[pc[2]], errors='coerce')})
        t = t[t.shop.str.match(r'^\d')]
        old = pd.concat([old[old.month != month], t.astype(str)]) if old is not None else t.astype(str)
        print(f'target: {os.path.basename(fp)} -> {month}: {len(t)} shops, PRE units {t.target_units.sum():,.0f}')
    save(old, 'targets_all.csv')

def band(x):
    if pd.isna(x): return None
    for lim, lab in [(49, '≤ 49'), (299, '50–299'), (599, '300–599'), (999, '600–999'), (1999, '1,000–1,999')]:
        if x <= lim: return lab
    return '2,000+'

def grp(n):
    u = n.upper()
    if re.search(r'INFINI|INFIN|INF ', u): return 'SIM INFINITE'
    if re.search(r'TRAVEL|EASYHOLIDAY', u): return 'SIM TRAVEL'
    if re.search(r'INTER|TOURIST', u): return 'SIM TOURIST'
    if re.search(r'MBPS|\d+MB\b|NET|MAX\d|READY|DATA|GB', u): return 'SIM READY NET'
    return 'SIM MASS'

def build():
    meta = json.load(open(os.path.join(ST, 'meta.json')))
    _raw = load_sim(); f, staff, price, names, _ = sales_tables(_raw)
    # hourly sales for the last 7 days (time-of-day analysis)
    h = _raw.copy(); h['BD'] = pd.to_datetime(h.BILL_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce'); h = h[h.BD.notna()]
    h['sign'] = h.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0); h['units'] = h.sign; h['net'] = h.sign * h.NET_AMOUNT.astype(float)
    h['date'] = h.BD.dt.strftime('%Y-%m-%d'); h['hour'] = h.BD.dt.hour
    h = h[h.date >= (h.BD.max().normalize() - pd.Timedelta(days=6)).strftime('%Y-%m-%d')]
    hourly = h.groupby(['date', 'hour', 'SHOP_CODE', 'PRODUCT_CODE'], as_index=False).agg(units=('units', 'sum'), net=('net', 'sum')).rename(columns={'SHOP_CODE': 'shop', 'PRODUCT_CODE': 'matcode'})
    hourly['units'] = hourly.units.astype(int); hourly['net'] = hourly.net.round(0).astype(int); hourly['shop'] = hourly.shop.astype(str); hourly['matcode'] = hourly.matcode.astype(str)
    k = load('stock.csv.gz'); allt = load('targets_all.csv')
    f['units'] = f.units.astype(int)
    # current year + last year's December (January MoM, Nami 1 Jan 2027) and the whole months of the last 60 days (Same Day LW, WoW, 28-day stock cover, 8-week lists);
    # the page's YTD figures count the current year only
    _mx = f.date.max(); f = f[f.date >= min(f'{int(_mx[:4]) - 1}-12-01', (pd.Timestamp(_mx) - pd.Timedelta(days=60)).strftime('%Y-%m-01'))]
    _mo = f.date.str[:7]; f = f[(_mo.str[:4] == _mx[:4]) | (_mo.map(_mo.value_counts()) >= 500)]  # a few stray bills (Dec 2025) are not a month
    k['aging'] = k.FIRST_AGING.astype(int)
    k['first'] = pd.to_datetime(k.FIRST_UPDATE_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce').dt.strftime('%Y-%m-%d')
    # targets: map old shop codes (before 801/1005 codes) by shop name to the newest code
    allt['target_units'] = pd.to_numeric(allt.target_units, errors='coerce'); allt['target_net'] = pd.to_numeric(allt.target_net, errors='coerce')
    norm = lambda s: re.sub(r'[^a-z0-9]', '', str(s).lower())
    isnew = allt.shop.str.startswith('801') | allt.shop.str.startswith('1005')
    newc = allt[isnew].sort_values('month').drop_duplicates('name', keep='last'); n2c = dict(zip(newc.name.map(norm), newc.shop))
    allt.loc[~isnew, 'shop'] = allt.loc[~isnew, 'name'].map(norm).map(n2c)
    allt = allt[allt.shop.notna()].drop_duplicates(['month', 'shop'])
    targets = allt[allt.target_units.fillna(0) > 0][['month', 'shop', 'target_units', 'target_net']].copy()
    targets['target_units'] = targets.target_units.round(2); targets['target_net'] = targets.target_net.round(0)
    # the new month's target file not out yet -> use the latest month's targets as a stand-in (src = month the numbers come from)
    targets['src'] = targets.month; curm = f.date.max()[:7]; tmax = targets.month.max()
    if curm > tmax:
        px = targets[targets.month == tmax].copy(); px['month'] = curm; targets = pd.concat([targets, px], ignore_index=True)
        print(f'targets: {curm} not loaded yet -> using {tmax} targets as a stand-in ({len(px)} shops)')
    lastm = allt.month.max()
    tg = allt.sort_values('month').drop_duplicates('shop', keep='last').drop(columns=['target_units', 'target_net'])
    tg = tg.merge(allt[allt.month == lastm][['shop', 'target_units', 'target_net']], on='shop', how='left')
    ww = set(allt.shop) - set(tg.loc[tg.type.isin(["Lotus's", 'Lotus']), 'shop'])
    # shops Nami added to WW outside the target files (state/extra_shops.csv: shop,name,region,type,province,dm,from) - sales count from `from`
    xs = load('extra_shops.csv'); xfrom = {}
    if xs is not None:
        xs = xs.fillna(''); xfrom = dict(zip(xs.shop, xs['from']))
        add = xs[~xs.shop.isin(set(tg.shop))][['shop', 'name', 'region', 'type', 'province', 'dm']].assign(month=lastm)
        if len(add): tg = pd.concat([tg, add], ignore_index=True)
        for c_, r_ in xs.set_index('shop').iterrows():  # file values win (area / type) until the shop appears in a target file
            if c_ not in set(allt.shop): tg.loc[tg.shop == c_, ['name', 'region', 'type', 'province', 'dm']] = [r_['name'], r_.region, r_.type, r_.province, r_.dm]
        ww |= set(xs.shop)
    # matcodes
    nm = pd.concat([names.rename(columns={'name': 'n'}), k[['PRODUCT_CODE', 'PN']].rename(columns={'PRODUCT_CODE': 'matcode', 'PN': 'n'})]).drop_duplicates('matcode')
    m = nm.rename(columns={'n': 'name'}); m['name'] = m.name.str.replace(r'^SIM,PRE,', '', regex=True)
    m = m[m.matcode.isin(set(f.matcode) | set(k.PRODUCT_CODE))]
    m['group'] = m.name.map(grp); m['esim'] = m.name.str.upper().str.contains('ESIM')
    mp = os.path.join(ST, 'master.xlsx')
    mm = pd.read_excel(mp, sheet_name='Master', dtype=str).drop_duplicates('MATERIAL_CODE').set_index('MATERIAL_CODE')
    mi = pd.read_excel(mp, sheet_name='Index Sim', dtype=str).drop_duplicates('PRODUCT_CODE').set_index('PRODUCT_CODE')
    m['group'] = m.matcode.map(mm.CUSTOM_MODEL).fillna(m.group)
    m['subgroup'] = m.matcode.map(mm.CUSTOM_SUBMODEL).fillna(m.matcode.map(mi.GROUP_SIM)).fillna(m.group)
    m['status'] = m.matcode.map(mm.PRODUCT_STATUS).fillna('-'); m['rank'] = m.matcode.map(mm.PRODUCT_RANK).fillna('-')
    rrp = {'3000096683': 535, '3000096684': 880, '3000096454': 49, '3000098016': 49, '3000080483': 399, '3000098814': 399, '3000093272': 49, '3000096034': 1790, '3000098816': 999, '3000093326': 299,
           '3000080422': 399, '3000080426': 399, '3000080424': 399, '3000080425': 399, '3000080484': 899}
    rrp.update({kk: float(v) for kk, v in mi.RRP.dropna().items() if str(v).strip() not in ('', '0')})
    price['price'] = price.price.astype(float)
    pm = price.groupby(['matcode', 'price']).n.sum().reset_index().sort_values(['matcode', 'n', 'price'], ascending=[True, False, True]).drop_duplicates('matcode').set_index('matcode').price
    m['price'] = m.matcode.map(pm).fillna(m.matcode.map(rrp)); m['band'] = m.price.map(band)
    # shops
    shops = pd.DataFrame({'shop': sorted(set(f.shop) | set(k.SHOP_CODE) | set(allt.loc[allt.month == lastm, 'shop']))})
    shops = shops.merge(tg, on='shop', how='left')
    shops['name'] = shops.name.fillna(shops.shop); shops['region'] = shops.region.fillna('ไม่มีในไฟล์เป้า'); shops['type'] = shops.type.fillna('-')
    shops = shops[shops.shop.isin(ww)].copy(); shops['area'] = shops.region; shops['company'] = 'Wire & Wireless (WW)'
    TY = {'matching': ('Matching Shop', 1), 'non_matching': ('Non Matching Shop', 2), 'HALL': ('Dtac Hall', 3), 'COCO': ('Dtac Coco', 4), 'TenTen': ('Ten Ten Shop', 6), "Lotus's": ("True Shop Lotus's", 5), 'Lotus': ("True Shop Lotus's", 5),
          'True_Center_Makro': ('สาขาที่ปิดแล้ว (SIS / Makro)', 99), 'SIS GROUP1': ('สาขาที่ปิดแล้ว (SIS / Makro)', 99), 'SIS GROUP2': ('สาขาที่ปิดแล้ว (SIS / Makro)', 99)}
    shops['stype'] = shops.type.map(lambda x: TY.get(x, ('ไม่ระบุ (ไม่อยู่ในไฟล์เป้า)', 9))[0]); shops['stype_order'] = shops.type.map(lambda x: TY.get(x, ('', 9))[1])
    shops = shops[['shop', 'company', 'month', 'name', 'region', 'type', 'province', 'dm', 'target_units', 'target_net', 'area', 'stype', 'stype_order']]
    f = f[f.shop.isin(ww)]; k = k[k.SHOP_CODE.isin(ww)]
    for c_, d_ in xfrom.items():
        if d_: f = f[~((f.shop == c_) & (f.date < d_))]
    # staff: most common name and shop
    staff = staff[staff.shop.isin(ww)]
    e = staff.groupby(['emp', 'name']).n.sum().reset_index().sort_values('n', ascending=False).drop_duplicates('emp')[['emp', 'name']]
    es = staff.groupby(['emp', 'shop']).n.sum().reset_index().sort_values('n', ascending=False).drop_duplicates('emp')[['emp', 'shop']]
    e = e.merge(es, on='emp')
    # stock
    k['ab'] = pd.cut(k.aging, [-1, 90, 180, 270, 365, 10 ** 6], labels=['a0_90', 'a91_180', 'a181_270', 'a271_365', 'a365p']).astype(str)
    ss = k.pivot_table(index=['SHOP_CODE', 'PRODUCT_CODE'], columns='ab', values='SERIAL', aggfunc='count', fill_value=0).reset_index().rename(columns={'SHOP_CODE': 'shop', 'PRODUCT_CODE': 'matcode'})
    for c in ['a0_90', 'a91_180', 'a181_270', 'a271_365', 'a365p']:
        if c not in ss: ss[c] = 0
    ss['qty'] = ss[['a0_90', 'a91_180', 'a181_270', 'a271_365', 'a365p']].sum(axis=1); ss['asof'] = meta.get('stock_asof', '')
    ex = k[k.aging >= 180][['SERIAL', 'SHOP_CODE', 'PRODUCT_CODE', 'LOCATION_NAME', 'first', 'aging']].rename(columns={'SERIAL': 'serial', 'SHOP_CODE': 'shop', 'PRODUCT_CODE': 'matcode', 'LOCATION_NAME': 'location'}).sort_values('aging', ascending=False)
    # watch lists (e.g. SIMs expiring in a given month) with sold / in-stock status
    w = load('watch_serials.csv'); ws = load('watch_sold.csv')
    xf = os.path.join(ST, 'watch_exclude_shops.txt'); WX_SHOPS = {l.split('#')[0].strip() for l in open(xf, encoding='utf-8')} - {''} if os.path.exists(xf) else set()
    wl = []
    if w is not None:
        w = w.fillna('')
        if 'expiry' not in w: w['expiry'] = ''
        if 'matcode' not in w: w['matcode'] = ''  # empty area / shop name must not become NaN (invalid JSON)
        kk = load('stock.csv.gz').drop_duplicates('SERIAL').set_index('SERIAL')
        shn = shops.set_index('shop').name.to_dict(); sha = shops.set_index('shop').area.to_dict()
        # shop master from 'Raw Data Prepaid' (WW-operated shops): partner shops (WW_FLAG != WW) are dropped, WW shops outside the target files get their name / area
        smf = os.path.join(ST, 'shop_master.csv')
        if os.path.exists(smf):
            sm = pd.read_csv(smf, dtype=str).fillna('')
            WX_SHOPS |= set(sm.loc[sm.WW_FLAG != 'WW', 'SHOP_CODE'])
            sm = sm[(sm.WW_FLAG == 'WW') & ~sm.SHOP_CODE.isin(set(shn))]
            ar = lambda a: re.sub(r'\s*\((.*)\)', r' - \1', a) if a.startswith('BMA') else ('UPC - ' + a if a else 'Unidentified')
            shn = {**dict(zip(sm.SHOP_CODE, sm.SHOP_NAME)), **shn}; sha = {**dict(zip(sm.SHOP_CODE, sm.AREA.map(ar))), **sha}
        n2s = {re.sub(r'\s+', ' ', str(v)).strip().lower(): k_ for k_, v in shn.items()}
        mname = m.set_index('matcode').name.to_dict()
        mprice = {k_: (float(v) if v == v else None) for k_, v in m.set_index('matcode').price.to_dict().items()}
        sold = {}
        if ws is not None:
            ws['BD'] = pd.to_datetime(ws.BILL_DATE, format='%m/%d/%Y %I:%M:%S %p', errors='coerce')
            for s_, g in ws.sort_values('BD').groupby('serial'):
                pay = g[g.ORDER_STATUS == 'Payment']; cn = g[g.ORDER_STATUS == 'CreditNote']
                if len(pay) > len(cn): sold[s_] = pay.iloc[-1]
        for _, r in w.iterrows():
            st_ = kk.loc[r.serial] if r.serial in kk.index else None
            code = st_.SHOP_CODE if st_ is not None else n2s.get(re.sub(r'\s+', ' ', str(r.shop_name)).strip().lower())
            x = sold.get(r.serial)
            row = {'serial': r.serial, 'list': r.list, 'expiry': r.expiry or None, 'shop': code, 'shop_name': shn.get(code, (str(code) + ' (Unidentified)') if code and st_ is not None else r.shop_name), 'area': sha.get(code, 'Unidentified' if st_ is not None else r.area) if code else r.area,
                   'matcode': st_.PRODUCT_CODE if st_ is not None else None, 'product': (mname.get(st_.PRODUCT_CODE) if st_ is not None else None),
                   'aging': int(st_.FIRST_AGING) if st_ is not None else None, 'location': st_.LOCATION_NAME if st_ is not None else None,
                   'in_stock': st_ is not None, 'status': 'sold' if x is not None else ('in_stock' if st_ is not None else 'not_found'),
                   'sold_date': x.BD.strftime('%Y-%m-%d') if x is not None else None, 'sold_time': x.BD.strftime('%H:%M') if x is not None else None,
                   'sold_shop': x.SHOP_CODE if x is not None else None, 'sold_shop_name': shn.get(x.SHOP_CODE, x.SHOP_CODE) if x is not None else None,
                   'sold_emp': x.SALE_CODE if x is not None else None, 'sold_emp_name': x.SALE_NAME if x is not None else None,
                   'sold_net': float(x.NET_AMOUNT) if x is not None else None, 'remark': (r.get('remark') or None) if isinstance(r.get('remark'), str) else None, 'stock_asof': meta.get('stock_asof', ''), 'sales_asof': meta.get('sales_asof', '')}
            if not row['shop'] and x is not None: row.update(shop=x.SHOP_CODE, shop_name=shn.get(x.SHOP_CODE, str(x.SHOP_CODE) + ' (Unidentified)'), area=sha.get(x.SHOP_CODE, 'Unidentified'))
            if row['matcode'] is None and x is not None: row['matcode'] = x.PRODUCT_CODE; row['product'] = mname.get(x.PRODUCT_CODE)
            if not row['matcode'] and r.get('matcode'): row['matcode'] = r.matcode; row['product'] = mname.get(r.matcode)
            row['price'] = mprice.get(row['matcode']) if row['matcode'] else None
            if str(row['shop']) in WX_SHOPS: continue  # True Shop by Partner (not WW) - see state/watch_exclude_shops.txt
            wl.append(row)
    json.dump(wl, open(os.path.join(OUT, 'watch_serials.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    if wl: print('  watch:', pd.DataFrame(wl).groupby(['list', 'status']).size().to_dict())
    f = f.sort_values(['date', 'shop', 'matcode', 'emp'])
    f[['date', 'shop', 'matcode', 'emp', 'units', 'amount', 'disc', 'net']].to_csv(os.path.join(OUT, 'sales_daily.csv'), index=False)
    for nmx, d in [('targets', targets[targets.shop.isin(ww)]), ('matcodes', m), ('shops', shops), ('staff', e), ('stock_by_shop', ss), ('aging_serials', ex)]:
        d = d.astype(object).where(d.notna(), None)
        json.dump(d.to_dict('records'), open(os.path.join(OUT, nmx + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(hourly.to_dict('records'), open(os.path.join(OUT, 'sales_hourly.json'), 'w'), separators=(',', ':'))
    # last stock file in which each shop still had each Matcode, for pairs that are at 0 now (out-of-stock analysis)
    sh_ = load('stock_hist.csv.gz'); lp = []
    if sh_ is not None and len(sh_):
        cur = set(zip(ss.shop.astype(str), ss.matcode.astype(str))) if len(ss) else set()
        g = sh_[sh_.shop.isin(ww) & (sh_['qty'].astype(int) > 0)].groupby(['shop', 'matcode'])['asof'].max().reset_index()
        snaps = sorted(sh_['asof'].unique()); nxt = {x: (snaps[i + 1] if i + 1 < len(snaps) else None) for i, x in enumerate(snaps)}
        lp = [{'shop': '_first', 'matcode': '_', 'last_pos': snaps[0], 'zero_at': None, 'n': len(snaps)}] + [{'shop': a, 'matcode': b, 'last_pos': c, 'zero_at': nxt.get(c)} for a, b, c in zip(g.shop, g.matcode, g['asof']) if (a, b) not in cur]
    json.dump(lp, open(os.path.join(OUT, 'stock_lastpos.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    it = load('ind_targets.csv')
    if it is not None:
        it = it.astype(object).where(it.notna(), None); json.dump(it.to_dict('records'), open(os.path.join(OUT, 'ind_targets.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    mp = load('manpower.csv')
    if mp is not None:
        mp = mp[mp.type.fillna('') != "Lotus's"].copy(); mp['asof'] = meta.get('manpower_asof', '')
        mp = mp.astype(object).where(mp.notna(), None)
        json.dump(mp.to_dict('records'), open(os.path.join(OUT, 'manpower.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(meta, open(os.path.join(OUT, 'meta.json'), 'w'))
    tot = f[f.date.str[:7] == f.date.max()[:7]]
    print(f"built: sales to {f.date.max()} ({meta.get('sales_asof')}), stock as of {meta.get('stock_asof')}, targets to {lastm}")
    yt = f[f.date.str[:4] == f.date.max()[:4]]; print(f"  YTD QTY {yt.units.sum():,} Net {yt.net.sum():,.0f} | month {f.date.max()[:7]} QTY {tot.units.sum():,} | latest day QTY {f[f.date == f.date.max()].units.sum():,} Net {f[f.date == f.date.max()].net.sum():,.0f}")
    print(f"  shops {len(shops)} matcodes {len(m)} staff {len(e)} stock {int(ss.qty.sum()):,} aged>=180 {len(ex)}")
    if lastm < f.date.max()[:7]: print(f'  WARNING: no target file for {f.date.max()[:7]} yet (latest target month {lastm}); attach Target_of_<Mon>_26 to update % target')

MP_SALES_ROLES = {'RR_Sales_OS', 'RR_Multi', 'Ret_chpn_1', 'Ret_chpn_1_OS', 'ITF', 'ITF_Apple', 'ITF_OS', 'ITF_Apple_OS', 'RR_Sales'}  # ASST_Sales excluded: assistants rarely sell SIM
def merge_manpower(fp, name=None):
    """Manpower roster (current staff) -> state/manpower.csv (only the columns the dashboard needs; no personal details)"""
    import mpstatus  # HQ's monthly REPORT_MANPOWER_WW (Nami 9 Dec 2026): leave / resign / new-staff status only, the roster stays
    if mpstatus.is_report(fp): mpstatus.merge(fp, name); return
    # the roster is the first sheet of Manpower_Update_*.xlsx, or sheet 'Name list_Retail' of HR's headcount workbook (Headcount vs Existing_data, Nami 3 Dec 2026)
    xl = pd.ExcelFile(fp); norm = lambda c: re.sub(r'\s+', ' ', str(c)).strip()
    def is_roster(sh): cs = [norm(c) for c in xl.parse(sh, nrows=0).columns]; return 'Employee ID' in cs and any(c.startswith('Role Report') for c in cs)
    names = sorted(xl.sheet_names, key=lambda sh: 0 if 'retail' in sh.lower() else 1)
    sheet = xl.sheet_names[0] if len(xl.sheet_names) == 1 else next(sh for sh in names if is_roster(sh))
    d = xl.parse(sheet, dtype=str); d.columns = [norm(c) for c in d.columns]
    col = lambda pre: next(c for c in d.columns if c.startswith(pre))
    out = pd.DataFrame({'emp': d['Employee ID'].str.strip(), 'name': (d[col('First Name [TH]')].fillna('') + ' ' + d[col('Last Name [TH]')].fillna('')).str.strip(),
        'company': d[col('Company')], 'role': d[col('Role Report')], 'shop': d[col('shop code WW')].fillna(d[col('shop code TUC')]), 'shop_name': d[col('ชื่อสาขา')],
        'area': d[col('เขต 1')], 'type': d[col('type')], 'leave': d[col('Project /ลา 6')].fillna(d[col('Project /ลา/Training')]),
        'doj': pd.to_datetime(d[col('Date Of Join (DOJ) (1)')], errors='coerce').dt.strftime('%Y-%m-%d')})
    out = out[out.emp.notna() & (out.emp != '')].drop_duplicates('emp')
    out['sales_role'] = out.role.isin(MP_SALES_ROLES).map({True: 1, False: 0})
    save(out, 'manpower.csv')
    m = re.search(r'(\d{1,2})[ _-]?([A-Za-z]{3})[a-z]*[ _-]?(\d{4}|\d{2})(?!\d)', os.path.basename(name or fp)); meta = json.load(open(os.path.join(ST, 'meta.json')))
    MON = {k: i + 1 for i, k in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])}
    m = m if m and m.group(2).title() in MON else None; y = m and (int(m.group(3)) + 2000 if len(m.group(3)) == 2 else int(m.group(3)))
    meta['manpower_asof'] = f"{y}-{MON[m.group(2).title()]:02d}-{int(m.group(1)):02d}" if m else ''
    json.dump(meta, open(os.path.join(ST, 'meta.json'), 'w'), indent=1)
    print('manpower:', len(out), 'staff from sheet', repr(sheet) + ',', int(out.sales_role.sum()), 'in sales roles, as of', meta['manpower_asof'])

def merge_indtarget(fp):
    """Individual target file (sheet 'Indy Target') -> state/ind_targets.csv (PRE unit + PRE revenue per employee x shop, by month)"""
    d = pd.read_excel(fp, sheet_name='Indy Target', header=1, dtype=str); d = d[d.emp_id8.notna()]
    m = re.search(r'of[ _]([A-Za-z]{3})[a-z]*[ _](\d{2})', os.path.basename(fp)); MON = {k: i + 1 for i, k in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])}
    month = f"20{m.group(2)}-{MON[m.group(1).title()]:02d}"
    pos = lambda r: 'RR Multi' if re.match(r'^RR_(Multi|Sales)', str(r)) else 'ITF Apple' if str(r).startswith('RR_ITF_Apple') else 'ITF' if str(r).startswith('RR_ITF') else 'Retention Champion' if str(r).startswith('Ret_chpn') else None
    out = pd.DataFrame({'month': month, 'emp': d.emp_id8.str.strip(), 'shop': d.shop_code.str.strip(), 'role': d.emp_type_2, 'pos': d.emp_type_2.map(pos),
        'pu': pd.to_numeric(d.iloc[:, 17], errors='coerce').round(2), 'pn': pd.to_numeric(d.iloc[:, 35], errors='coerce').round(0)})
    old = load('ind_targets.csv'); out = pd.concat([old[old.month != month], out]) if old is not None else out
    save(out, 'ind_targets.csv'); print('individual targets', month, (out.month == month).sum(), 'rows · PRE units', out[out.month == month].pu.sum(), '· PRE net', out[out.month == month].pn.sum())

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--sales', nargs='*', default=[]); ap.add_argument('--stock'); ap.add_argument('--target', nargs='*', default=[]); ap.add_argument('--master')
    ap.add_argument('--watch', help='CSV/XLSX of serials to track (column Serial)'); ap.add_argument('--watch-label', default='ซิมหมดอายุ'); ap.add_argument('--mom2750', help='HQ Prepaid_Sales_By_Store_<ddmmyyyy>.xlsx (2,750 SIM %MoM by shop)'); ap.add_argument('--snexpiry', help='SN expiry snapshot xlsx from HQ (replaces the expiring-SIM lists)'); ap.add_argument('--manpower', help='Manpower roster xlsx (current staff)'); ap.add_argument('--indtarget', help='Individual target xlsx (sheet Indy Target)')
    ap.add_argument('--vivo-target', nargs='*', default=[], help='VIVO Target xlsx (sheet TARGET_FOR_OPERATION)'); ap.add_argument('--pc', help='PC Brand Update xlsx (Vivo PC per shop)'); ap.add_argument('--vivo-hist', nargs='*', default=[], help='central-system VIVO sales xlsx'); ap.add_argument('--vivo-rrp', help='Vivo RRP xlsx (Model | RRP) for the Gross unit')
    ap.add_argument('--mongkol', nargs='*', default=[], help='Mongkol_Indi_Staff_MONGKOL_QTY_<yyyymm>.csv'); ap.add_argument('--mix-target', nargs='*', default=[], help='<yyyymm>_Target by Brand / Target GIA by CATEGORY xlsx'); ap.add_argument('--longevity', nargs='*', default=[], help='True_Mobile_Care / Extended_W / Trade_In / Downsell csv'); ap.add_argument('--service', nargs='*', default=[], help='ServiceLevel_Shops / OnTime_by_Shop / iCSAT_by_Shop csv'); ap.add_argument('--retention', nargs='*', default=[], help='Retention_Shops_<date> <product>.csv'); ap.add_argument('--pl', help='Performance Report (Model WW) xlsb/xlsx: P&L per shop'); ap.add_argument('--allprod', help='All Product Rawdata (latest 2 months, with SALE_ID)'); ap.add_argument('--tol-raw', help='TrueOnline Rawdata xlsx'); ap.add_argument('--tvs-raw', help='TrueVision Rawdata xlsx'); ap.add_argument('--postpay', help='Postpaid Rawdata xlsx (sheet Rawdata) for the Shop Performance page'); ap.add_argument('--gia-target', help="Nami's GIA report xlsx (GIA_North_<Mon>_<d>.xlsx: shops + month targets)"); ap.add_argument('--ln-split', help='Summary_877X <Mon> xlsx: 8779 target split per product for the Lower North page'); ap.add_argument('--ln-warroom', help='War Room xlsx: focus boards (Battle / loans / game plans) for the Lower North page'); ap.add_argument('--ln-schedule', nargs='*', default=[], help='*ตารางงาน*.xlsx: staff schedules (days off) for the Lower North page'); ap.add_argument('--loan', nargs='*', default=[], help='ไม่มีสินเชื่อ_<type>_<yyyymm>.xlsx (path::original name): loans for the Lower North Summary page')
    ap.add_argument('--tradein', nargs='*', default=[], help='Trade_In_Shops / Trade_In_Sales_<yyyy-mm-dd>.csv (tradein.py)')
    ap.add_argument('--xtarget', nargs='*', default=[], help='Apple Sheep / Extended Service / Mobile Care / Retention Churn Cap target xlsx (xtarget.py)')
    ap.add_argument('--sr-device', help='3.Self Refresh Device Rawdata xlsx (selfrefresh.py)'); ap.add_argument('--sr-prepaid', help='3.Self Refresh Prepaid Rawdata xlsx (selfrefresh.py)')
    a = ap.parse_args()
    if a.watch: add_watch(a.watch, a.watch_label)
    if a.snexpiry: load_snexpiry(a.snexpiry)
    if a.mom2750: import mom2750; mom2750.load(a.mom2750)
    if a.manpower: mp_fp, _, mp_name = a.manpower.partition('::'); merge_manpower(mp_fp, mp_name or None)
    if a.indtarget: merge_indtarget(a.indtarget)
    if a.indtarget: _vivo(perf.merge_indtarget, a.indtarget)
    if a.postpay: _vivo(perf.merge_postpay, a.postpay)
    if a.tol_raw: _vivo(perf.merge_tol, a.tol_raw)
    if a.tvs_raw: _vivo(perf.merge_tvs, a.tvs_raw)
    if a.allprod: _vivo(perf.merge_allprod, a.allprod)
    if a.sr_device: _vivo(selfrefresh.merge_device, a.sr_device)
    if a.sr_prepaid: _vivo(selfrefresh.merge_prepaid, a.sr_prepaid)
    if a.pl: _vivo(perf.merge_pl, a.pl)
    for fp in a.retention: _vivo(perf.merge_retention, fp)
    for fp in a.service: _vivo(perf.merge_service, fp)
    for fp in a.longevity: _vivo(perf.merge_longevity, fp)
    for fp in a.mix_target:
        _vivo(perf.merge_mix_target, fp); _vivo(tecno.merge_target, fp)
        if 'gia' not in os.path.basename(fp).lower(): _vivo(vivo.merge_target, fp)  # Target by Brand also carries the VIVO target
    for fp in a.mongkol: _vivo(perf.merge_mongkol, fp)
    if a.xtarget:
        import xtarget
        for fp in a.xtarget: _vivo(xtarget.merge, fp)
    if a.master:
        import shutil; shutil.copy(a.master, os.path.join(ST, 'master.xlsx')); print('master replaced')
    if a.target: merge_targets(a.target)
    for fp in a.target: _vivo(perf.merge_target, fp); _vivo(gia.merge_retail_target, fp)
    if a.sales: merge_sales(a.sales)
    if a.stock: merge_stock(a.stock)
    for fp in a.vivo_target: vivo.merge_target(fp)
    for fp in a.vivo_hist: vivo.merge_hist(fp)
    if a.pc: vivo.merge_pc(a.pc)
    if a.ln_split: _vivo(ln.merge_split, a.ln_split)
    if a.ln_warroom: _vivo(ln.merge_warroom, a.ln_warroom)
    if a.ln_schedule:
        import dayoff
        for fp in a.ln_schedule: _vivo(dayoff.merge_file, fp)
    if a.tradein:
        import tradein
        for x in a.tradein: p, _, nm = x.partition('::'); _vivo(tradein.merge_file, p, nm or None)
    if a.loan:
        import loan
        for x in a.loan: p, _, nm = x.partition('::'); _vivo(loan.merge_file, p, nm or None)
    if a.vivo_rrp: vivo.merge_rrp(a.vivo_rrp)
    if a.gia_target: gia.merge_target(a.gia_target)
    build()
    _vivo(vivo.build)
    _vivo(tecno.build)
    import mom2750; _vivo(mom2750.build)
    _vivo(gia.build)
    _vivo(perf.build)
