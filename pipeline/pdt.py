"""Staff productivity (PDT) benchmarks for the /ln/ Staff tab (Nami 5 Dec 2026).

Per-staff sales of the Lower North shops compared with the per-staff average of: the Lower North area (the page's shops), UPC I, UPC, Retail (all WW shops).
Per staff = sales MTD of a group ÷ HR headcount of that group (state/manpower.csv: sales roles, not on leave, without the roles the Staff tab hides).
A sale counts for the salesperson's own shop / area / role in the HR roster; a sale whose salesperson is not in the roster counts only for
"every role", at the shop where it was billed.
Sources (all nationwide):
  Postpay / True Online  HQ form response sheets (forms.py -> store_forms: state/nat_forms_<YYYY-MM>.csv.gz, closed sales, a number closed twice once)
  Device                 TSM daily_sales Device lines (update.merge_sales -> add_sales: state/nat_dev_<YYYY-MM>.csv.gz, day x shop x emp x brand)
  GIA                    gia.py's state/gia_sales_<YYYY-MM>.csv.gz       Prepay  state/sim_<YYYY-MM>.csv.gz (Payment +1 / CreditNote -1)
True Visions has no nationwide daily source with the salesperson, so it is not part of the comparison.
"""
import json, os, re
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ST = os.path.join(HERE, 'state')
FMT = '%m/%d/%Y %I:%M:%S %p'
HIDE = {'RM', 'ASST_Sales', 'Ret_master', 'FRM', 'Rescue'}  # same as the Staff tab (Nami)
UPC1 = {'UPC - Central Northeast', 'UPC - Lower North', 'UPC - Lower Northeast', 'UPC - Upper North', 'UPC - Upper Northeast'}  # region UPC I (Mongkol staff file)
TOPN = 12

def _p(n): return os.path.join(ST, n)
def _load(n): return pd.read_csv(_p(n), dtype=str, keep_default_na=False, na_values=['']) if os.path.exists(_p(n)) else None
def _num(s): return pd.to_numeric(s, errors='coerce').fillna(0)
def _meta(): return json.load(open(_p('meta.json'))) if os.path.exists(_p('meta.json')) else {}

def roster():
    m = _load('manpower.csv')
    if m is None: return None
    return m.fillna('')

def ww_shops():
    m = roster(); return set(m.shop[m.shop != '']) if m is not None else set()

def _items():
    it = _load('perf_items.csv')
    return {r.code: (r.model, r.brand, r.cat) for r in it.itertuples()} if it is not None else {}

# ---------- Device lines nationwide (hook in update.merge_sales, after ln.add_sales)
def add_sales(raw):
    import perf, ln
    if 'DESCRIPTION' not in raw: return
    ww = ww_shops()
    if not ww: print('pdt: no roster yet'); return
    bd = pd.to_datetime(raw.BILL_DATE, format=FMT, errors='coerce'); day = bd.dt.strftime('%Y-%m-%d')
    cnt = day.value_counts(); main = {d for d, x in cnt.items() if x >= 100}
    m_ = _meta(); asof = m_.get('nat_dev_day_asof', {})
    f_asof = {d: bd[day == d].max().strftime('%Y-%m-%d %H:%M:%S') for d in main}
    replace = {d for d in main if f_asof[d] >= asof.get(d, '')}
    shop = raw.SHOP_CODE.astype(str).str.strip()
    v = raw[shop.isin(ww) & raw.DESCRIPTION.map(perf.is_device) & day.isin(replace)].copy()
    im = _items()
    v['shop'] = shop[v.index]; v['day'] = day[v.index]; v['emp'] = v.SALE_CODE.fillna('').astype(str).str.strip()
    v['brand'] = [ln._brand_sub(str(c).strip(), d, 'D', im)[0] for c, d in zip(v.PRODUCT_CODE, v.DESCRIPTION)] if len(v) else []
    v['q'] = _num(v.QTY); v['n'] = _num(v.NET_AMOUNT)
    agg = v.groupby(['day', 'shop', 'emp', 'brand'], as_index=False)[['q', 'n']].sum() if len(v) else pd.DataFrame(columns=['day', 'shop', 'emp', 'brand', 'q', 'n'])
    for m in sorted({d[:7] for d in replace}):
        name = f'nat_dev_{m}.csv.gz'; old = _load(name); days = {d for d in replace if d[:7] == m}
        part = agg[agg.day.isin(days)]
        if old is not None: old = old[~old.day.isin(days)]
        out = part if old is None else pd.concat([old, part.astype(str)])
        out.sort_values(['day', 'shop', 'emp', 'brand']).to_csv(_p(name), index=False, compression='gzip')
    for d in replace: asof[d] = f_asof[d]
    m_ = _meta(); m_['nat_dev_day_asof'] = asof; json.dump(m_, open(_p('meta.json'), 'w'), indent=1)
    print(f'pdt: nationwide device days {sorted(replace) or "-"} · {int(v.q.sum()) if len(v) else 0} units · {v.shop.nunique() if len(v) else 0} shops')

# ---------- Postpay / True Online form rows nationwide (forms.py, every run that read both sheets)
def all_shops():
    s = ww_shops(); sm = _load('shop_master.csv')
    if sm is not None: s |= set(sm.SHOP_CODE.astype(str).str.strip())
    return s

def ptype_cat(v):
    v = str(v or '').strip()
    if not v: return 'ไม่ระบุประเภท'
    if 'มงคล' in v or 'เบอร์สวย' in v: return 'เบอร์มงคล'
    m = re.match(r'^Sim Only\s*\((.+)\)$', v)
    return 'Sim Only · ' + m.group(1).strip() if m else v

def store_forms(df):
    """df = forms.parse(rows, kind, all_shops()) of both sheets -> closed sales per day x shop x emp x kind x type; returns True when a file changed"""
    import gzip, hashlib
    d = df[(df.closed.astype(int) == 1) & (df.dup.astype(int) == 0)].copy()
    d['day'] = d.ts.str[:10]; d['cat'] = [ptype_cat(p) if k == 'P' else 'Register' for k, p in zip(d.kind, d.ptype)]
    d['q'] = 1.0; d['n'] = _num(d.rev)
    changed = False
    for m, part in d.groupby(d.ts.str[:7]):
        g = part.groupby(['kind', 'day', 'shop', 'emp', 'cat'], as_index=False)[['q', 'n']].sum()
        fp = _p(f'nat_forms_{m}.csv.gz'); new = g.to_csv(index=False).encode('utf-8')
        old = gzip.open(fp).read() if os.path.exists(fp) else b''
        if hashlib.md5(old).digest() != hashlib.md5(new).digest():
            with gzip.GzipFile(fp, 'wb', mtime=0) as f: f.write(new)
            changed = True
    return changed

# ---------- categories
def pre_cat(desc):
    d = str(desc).upper(); lab = d.split(',', 2)[2] if d.count(',') >= 2 else d
    for pat, c in ((r'(^|[^0-9])12M', 'ซิมรายปี'), (r'(^|[^0-9])6M', 'ซิม 6 เดือน'), (r'(^|[^0-9])3M', 'ซิม 3 เดือน'), (r'TRAVEL', 'Travel'), (r'INFINIT', 'Infinite'),
                   (r'HELLO', 'Hello'), (r'NET|READY', 'ซิมเน็ต (NET / READY)')):
        if re.search(pat, lab): return c
    return 'อื่นๆ'

GIA_KW = (('FILM', 'FILM'), ('CASE', 'CASE'), ('PWB', 'POWERBANK'), ('POWER BANK', 'POWERBANK'), ('CABLE', 'CABLE'), ('CHARGER', 'CHARGER'), ('ADAPTER', 'CHARGER'),
          ('AIRPODS', 'AIRPODS'), ('BUDS', 'BUDS'), ('ENCO', 'BUDS'), ('EARBUD', 'BUDS'), ('WATCH', 'WEARABLE'), ('BAND', 'WEARABLE'), ('HEADSET', 'HEADSET'), ('HEADPHONE', 'HEADSET'))
def gia_type(code, desc, im):
    if code in im and isinstance(im[code][2], str) and im[code][2]:
        t = im[code][2].split('/')[-1].strip().upper()
        return 'WEARABLE' if t == 'SMART WATCH' else t
    d = str(desc).upper()
    if d.startswith('OTT'): return 'OTT BOX'
    if d.startswith(('IOT', 'T,IOT')): return 'IOT'
    for k, t in GIA_KW:
        if k in d: return t
    return 'OTHERS'

# ---------- lines of the month: [prod, dim, day, shop, emp, cat, q, n]
def _lines(month, ww):
    import gia, ln
    im = _items(); out = []
    f = _load(f'nat_forms_{month}.csv.gz')
    if f is not None and len(f):
        for k in ('P', 'T'):
            x = f[f.kind == k]
            out.append(pd.DataFrame({'prod': k, 'dim': 'c', 'day': x.day, 'shop': x.shop, 'emp': x.emp.fillna(''), 'cat': x.cat, 'q': _num(x.q), 'n': _num(x.n)}))
    d = _load(f'nat_dev_{month}.csv.gz')
    if d is not None and len(d):
        out.append(pd.DataFrame({'prod': 'D', 'dim': 'c', 'day': d.day, 'shop': d.shop, 'emp': d.emp.fillna(''), 'cat': d.brand.fillna('อื่นๆ'), 'q': _num(d.q), 'n': _num(d.n)}))
    g = _load(f'gia_sales_{month}.csv.gz')
    if g is not None and len(g):
        g = g[g.SHOP_CODE.isin(ww) & g.DESCRIPTION.map(gia.group).notna()].copy()
        g['day'] = pd.to_datetime(g.BILL_DATE, format=FMT, errors='coerce').dt.strftime('%Y-%m-%d'); g = g[g.day.notna()]
        code = g.PRODUCT_CODE.astype(str).str.strip(); emp = g.SALE_CODE.fillna('').astype(str).str.strip(); q = _num(g.QTY); n = _num(g.NET_AMOUNT)
        b = [ln._brand_sub(c, x, 'G', im)[0] for c, x in zip(code, g.DESCRIPTION)]
        t = [gia_type(c, x, im) for c, x in zip(code, g.DESCRIPTION)]
        out.append(pd.DataFrame({'prod': 'G', 'dim': 'b', 'day': g.day, 'shop': g.SHOP_CODE, 'emp': emp, 'cat': b, 'q': q, 'n': n}))
        out.append(pd.DataFrame({'prod': 'G', 'dim': 't', 'day': g.day, 'shop': g.SHOP_CODE, 'emp': emp, 'cat': t, 'q': q, 'n': n}))
    s = _load(f'sim_{month}.csv.gz')
    if s is not None and len(s):
        s = s[s.SHOP_CODE.isin(ww)].copy(); sign = s.ORDER_STATUS.map({'Payment': 1, 'CreditNote': -1}).fillna(0); s = s[sign != 0]; sign = sign[s.index]
        s['day'] = pd.to_datetime(s.BILL_DATE, format=FMT, errors='coerce').dt.strftime('%Y-%m-%d')
        out.append(pd.DataFrame({'prod': 'R', 'dim': 'c', 'day': s.day, 'shop': s.SHOP_CODE, 'emp': s.SALE_CODE.fillna('').astype(str).str.strip(),
                                 'cat': s.DESCRIPTION.map(pre_cat), 'q': sign.astype(float), 'n': sign * _num(s.NET_AMOUNT)}))
    return pd.concat(out, ignore_index=True) if out else None

def shop_types():
    """shop -> Shop Type as on the Lower North page (ln.TYPE): Matching Shop / Dtac Hall / Coco; other True Shops (Non Matching, Lotus, Makro, SIS ...) = Non Matching"""
    m = _load('shop_master.csv')
    if m is None: return {}
    def t(ch):
        c = (ch or '').upper()
        return 'Dtac Hall' if 'HALL' in c else 'Coco' if 'COCO' in c else 'Matching Shop' if c.endswith(' MATCHING') and 'NON' not in c else 'Non Matching'
    return {r.SHOP_CODE: t(r.CHANNEL) for r in m.itertuples()}

def build(month, page_shops):
    """-> {month, asof: {prod: last day}, roles: [[role, n Retail]], hc: {scope: {role: n}}, v: {prod: {dim: {scope: {role: {cat: [q, n]}}}}}}
    scope = LN (the page's shops) / UPC I / UPC / Retail / a page shop code; role '*' = every role"""
    m = roster()
    if m is None: return None
    ww = set(m.shop[m.shop != '']); page = set(page_shops)
    shop_area = m[m.area != ''].groupby('shop').area.agg(lambda a: a.value_counts().index[0]).to_dict()
    st = m[(m.sales_role == '1') & ~m.role.isin(HIDE) & (m.leave == '') & (m.shop != '') & ~m.area.str.contains('VDO|Retail Operation')].copy()
    st['role'] = st.role.str.replace(r'_OS$', '', regex=True)  # Nami 5 Dec 2026: outsource staff count in the same position (ITF_OS = ITF, RR_Sales_OS = RR_Sales)
    ty = shop_types()
    def scopes(shop, area):
        s = []
        if shop in page: s += [shop, 'LN']
        if area in UPC1: s.append('UPC I')
        if area.startswith('UPC -'): s.append('UPC')
        if area and 'VDO' not in area: s.append('Retail')
        t = ty.get(shop)  # Nami 8 Dec 2026: a shop is compared with the same Shop Type -> scopes 'UPC I|Coco', 'Retail|Matching Shop' ...
        return s + [f'{x}|{t}' for x in s if t and x in ('UPC I', 'UPC', 'Retail')]
    hc = {}
    for r in st.itertuples():
        for sc in scopes(r.shop, r.area):
            h = hc.setdefault(sc, {}); h['*'] = h.get('*', 0) + 1; h[r.role] = h.get(r.role, 0) + 1
    x = _lines(month, ww)
    if x is None or not len(x): return {'month': month, 'asof': {}, 'roles': [], 'hc': hc, 'v': {}}
    emp = {r.emp: (r.role, r.shop, r.area) for r in st.itertuples()}
    info = [emp.get(e) or (None, s, shop_area.get(s, '')) for e, s in zip(x.emp, x.shop)]
    x['role'] = [i[0] for i in info]; x['hshop'] = [i[1] for i in info]; x['area'] = [i[2] for i in info]
    x = x[x.area != '']
    rows = []
    for (sh, ar), g in x.groupby(['hshop', 'area']):
        for sc in scopes(sh, ar): rows.append(g.assign(scope=sc))
    y = pd.concat(rows, ignore_index=True)
    allr = y.assign(role='*'); y = pd.concat([allr, y[y.role.notna()]], ignore_index=True)
    v = {}
    for (p, dm), g in y.groupby(['prod', 'dim']):
        top = g[(g.scope == 'Retail') & (g.role == '*')].groupby('cat').q.sum().sort_values(ascending=False)
        keep = set(top.index[:TOPN]) if dm != 'c' or p != 'P' else set(top.index)
        g = g.assign(cat=g.cat.where(g.cat.isin(keep), 'อื่นๆ'))
        a = g.groupby(['scope', 'role', 'cat'])[['q', 'n']].sum()
        t = g.groupby(['scope', 'role'])[['q', 'n']].sum()
        node = v.setdefault(p, {}).setdefault(dm, {})
        for (sc, rl, c), r in a.iterrows(): node.setdefault(sc, {}).setdefault(rl, {})[c] = [round(float(r.q), 2), round(float(r.n), 2)]
        for (sc, rl), r in t.iterrows(): node[sc][rl]['ALL'] = [round(float(r.q), 2), round(float(r.n), 2)]
    asof = {p: g.day.max() for p, g in x.groupby('prod')}
    roles = st.role.value_counts()
    return {'month': month, 'asof': asof, 'roles': [[r, int(n)] for r, n in roles.items()], 'hc': hc, 'v': v}
