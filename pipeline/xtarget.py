"""Extra monthly targets (Nami, 5 Dec 2026) - shop and staff level, from HQ's separate target files:
  <n> Retail WW Apple Sheep Target <Mon> <yy>_<date> V.<n>.xlsx          sheets TARGET_BOTTOMUP (shop x CASE / OTHERS) + Individual Target (APPLE SHEEP QTY / REV)
  <n> Retail WW Target Extended Service of <Mon> <yy>_<date> V.<n>.xlsx  sheets Target by Store (SHOP_WW, QTY, NET_AMOUNT) + Individual Target (QTY, NET_AMOUNT)
  <n> Retail WW Target Mobile Care of <Mon> <yy>_<date> V.<n>.xlsx       same layout as Extended (NET_AMOUNT = 0: units only)
  <n> Retail WW Retention Churn Cap of <Mon> <yy>_<date> V.<n>.xlsx      sheets Shop Target (Churn Value) / Shop Target (Downsell) (cols 9-11 = TMH, TOL, TVS)
                                                                          + Indy Target (header row 4: cols 12-14 Downsell, 15-17 Churn Value TMH/TOL/TVS)
-> state/x_targets.csv [month, prod, level (shop|emp), shop, emp, sub, q, n, ver]. A newer file of the same product + month replaces it.
prod: AS (Apple Sheep), EXT (Extended Service), TMC (True Mobile Care), CHURN (churn value cap, baht), DSELL (downsell, baht)."""
import os, re
import pandas as pd

ST = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'state')
FP = os.path.join(ST, 'x_targets.csv')
COLS = ['month', 'prod', 'level', 'shop', 'emp', 'sub', 'q', 'n', 'ver']
MONS = {m: i + 1 for i, m in enumerate(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'])}

def kind(name):
    n = name.lower()
    if 'retail ww' not in n and 'retail_ww' not in n: return None
    if 'apple sheep' in n or 'applesheep' in n: return 'AS'
    if 'extended service' in n: return 'EXT'
    if 'mobile care' in n: return 'TMC'
    if 'churn cap' in n: return 'CHURN'
    return None

def _month(name):
    m = re.search(r'\b([A-Za-z]{3})[a-z]*[ _]+(\d{2})(?:\b|_)', name)
    while m and m.group(1).lower() not in MONS: m = re.search(r'\b([A-Za-z]{3})[a-z]*[ _]+(\d{2})(?:\b|_)', name[m.end():])
    if not m: raise ValueError('no month in the file name: ' + name)
    return f'20{m.group(2)}-{MONS[m.group(1).lower()]:02d}'

def _ver(name):
    m = re.search(r'V\.?\s*(\d+)', name, re.I); d = re.search(r'_(20\d{6})', name)
    return f"{d.group(1) if d else ''} V.{m.group(1) if m else '?'}"

code8 = lambda s: s.astype(str).str.replace(r'\.0$', '', regex=True).str.strip().str[-8:]
emp8 = lambda s: s.astype(str).str.replace(r'\.0$', '', regex=True).str.strip().str.zfill(8)
num = lambda s: pd.to_numeric(s, errors='coerce').fillna(0.0)

def _sheet(xl, *names):
    for n in names:
        for s in xl.sheet_names:
            if s.strip().lower() == n.lower(): return s
    raise ValueError(f'sheet {names[0]} not found ({xl.sheet_names})')

def _hdr(df):
    df.columns = [str(c).strip() for c in df.columns]; return df

def _indiv(xl, qcol, ncol):
    d = _hdr(xl.parse(_sheet(xl, 'Individual Target'), header=1, dtype=str))
    d = d[d['emp_id8'].notna() & d['shop_code'].notna()]
    return pd.DataFrame({'level': 'emp', 'shop': code8(d['shop_code']), 'emp': emp8(d['emp_id8']), 'sub': '',
                         'q': num(d[qcol]) if qcol else 0.0, 'n': num(d[ncol]) if ncol else 0.0})

def parse(fp, name=None):
    name = name or os.path.basename(fp); k = kind(name)
    if not k: raise ValueError('not an extra target file: ' + name)
    xl = pd.ExcelFile(fp); parts = []
    if k == 'AS':
        s = _hdr(xl.parse(_sheet(xl, 'TARGET_BOTTOMUP'), dtype=str)); s = s[s['SHOP_CODE'].notna()]
        parts.append(pd.DataFrame({'prod': 'AS', 'level': 'shop', 'shop': code8(s['SHOP_CODE']), 'emp': '', 'sub': s['CATEGORY'].fillna('').str.strip(),
                                   'q': num(s['Target QTY']), 'n': num(s['Target NET AMOUNT'])}))
        parts.append(_indiv(xl, 'APPLE SHEEP QTY', 'APPLE SHEEP REV').assign(prod='AS'))
    elif k in ('EXT', 'TMC'):
        s = _hdr(xl.parse(_sheet(xl, 'Target by Store'), dtype=str)); s = s[s['SHOP_WW'].notna()]
        parts.append(pd.DataFrame({'prod': k, 'level': 'shop', 'shop': code8(s['SHOP_WW']), 'emp': '', 'sub': '', 'q': num(s['QTY']), 'n': num(s['NET_AMOUNT'])}))
        parts.append(_indiv(xl, 'QTY', 'NET_AMOUNT').assign(prod=k))
    else:
        for prod, sh in (('CHURN', 'Shop Target (Churn Value)'), ('DSELL', 'Shop Target (Downsell)')):
            raw = xl.parse(_sheet(xl, sh), header=None, dtype=str)
            body = raw[raw[0].astype(str).str.fullmatch(r'\d{8}(\.0)?')]
            for j, sub in ((9, 'TMH'), (10, 'TOL'), (11, 'TVS')):
                parts.append(pd.DataFrame({'prod': prod, 'level': 'shop', 'shop': code8(body[0]), 'emp': '', 'sub': sub, 'q': 0.0, 'n': num(body[j])}))
        raw = xl.parse(_sheet(xl, 'Indy Target'), header=None, dtype=str)
        hi = next(i for i in range(10) if str(raw.iat[i, 0]).strip() == 'emp_id8')
        label = ' '.join(str(x) for x in raw.iloc[:hi, 12:18].fillna('').values.ravel()).lower()
        first = 'CHURN' if label.find('churn') >= 0 and (label.find('down') < 0 or label.find('churn') < label.find('down')) else 'DSELL'  # header block order (sums: Downsell first in Dec'26 V.2)
        blocks = {first: 12, ('DSELL' if first == 'CHURN' else 'CHURN'): 15}
        body = raw.iloc[hi + 1:]; body = body[body[0].notna() & body[3].notna() & body[0].astype(str).str.strip().ne('')]
        for prod, c0 in blocks.items():
            for j, sub in enumerate(('TMH', 'TOL', 'TVS')):
                parts.append(pd.DataFrame({'prod': prod, 'level': 'emp', 'shop': code8(body[3]), 'emp': emp8(body[0]), 'sub': sub, 'q': 0.0, 'n': num(body[c0 + j])}))
    out = pd.concat(parts, ignore_index=True)
    out = out[(out.q != 0) | (out.n != 0)]
    out = out.groupby(['prod', 'level', 'shop', 'emp', 'sub'], as_index=False)[['q', 'n']].sum()
    out.insert(0, 'month', _month(name)); out['ver'] = _ver(name)
    return out[COLS]

def merge(fp, name=None):
    new = parse(fp, name); prods = set(new['prod']); month = new.month.iat[0]
    cur = pd.read_csv(FP, dtype=str, keep_default_na=False) if os.path.exists(FP) else pd.DataFrame(columns=COLS)
    cur = cur[~((cur.month == month) & cur['prod'].isin(prods))]
    out = pd.concat([cur, new.astype(str)], ignore_index=True).sort_values(['month', 'prod', 'level', 'shop', 'emp', 'sub'])
    out.to_csv(FP, index=False)
    for p in sorted(prods):
        x = new[new['prod'] == p]; sh, em = x[x.level == 'shop'], x[x.level == 'emp']
        print(f'xtarget {p} {month} {new.ver.iat[0]}: {sh.shop.nunique()} shops q {sh.q.sum():,.0f} n {sh.n.sum():,.0f} · {em.emp.nunique()} staff q {em.q.sum():,.0f} n {em.n.sum():,.0f}')
    return new

if __name__ == '__main__':
    import sys
    for f in sys.argv[1:]: merge(f)
