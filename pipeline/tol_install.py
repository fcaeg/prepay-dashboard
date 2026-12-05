"""True Online installs for the /ln/ overview (Nami 5 Dec 2026).

Source: HQ sheet "Pending Install TOL <MON> <YY>" (one file a month, link-shared), one tab a day:
"Pending WW <d> <Month>" = every TOL order with its install appointment that day, its Status (Connected / Pending /
ลูกค้าไม่พร้อม นัดหมายใหม่ / ลูกค้ายืนยัน ยกเลิก ...) and Remark. The file is read as one xlsx export.

state/ln_tol_install.json = {"files": {"YYYY-MM": sheet id}, "asof": "...", "rows": {"YYYY-MM": [[appoint YYYY-MM-DD, shop, register YYYY-MM-DD, asset, emp, status, remark], ...]}}
Lower North shops only. A new month's file: add its id under "files"."""
import datetime, io, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'ln_tol_install.json')
FILES = {'2026-12': '1Tm3pmXFDUVmFAycoiSbA312BYwe6Pj6h2x-8ZSdUT8A'}
TAB = re.compile(r'^\s*Pending\s+WW\s+(\d{1,2})\s+([A-Za-z]+)', re.I)


def load():
    if os.path.exists(FP): return json.load(open(FP, encoding='utf-8'))
    return {'files': dict(FILES), 'asof': '', 'rows': {}}


def _date(v, month):
    """'12/4/2026' (m/d/Y), a datetime, or '' -> 'YYYY-MM-DD'"""
    if isinstance(v, (datetime.date, datetime.datetime)): return v.strftime('%Y-%m-%d')
    v = str(v or '').strip()
    m = re.match(r'^(\d{1,2})/(\d{1,2})/(\d{4})', v)
    if m:
        a, b, y = map(int, m.groups())
        # the sheet writes m/d/Y; fall back to d/m/Y when the month would not fit
        mo, d = (a, b) if a <= 12 and (f'{y}-{a:02d}' == month or b > 12) else (b, a)
        try: return datetime.date(y, mo, d).isoformat()
        except ValueError: return ''
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', v)
    return m.group(0) if m else ''


def parse_tab(rows, month, day, shops):
    """rows of one day tab -> LN rows. The header row holds 'Shop Code' and 'Status' (above it sits the area summary)."""
    hi = next((i for i, r in enumerate(rows) if any(str(x).strip().lower() == 'shop code' for x in r) and any(str(x).strip().lower() == 'status' for x in r)), None)
    if hi is None:  # some day tabs lose the header row: same layout as the other tabs (B SOURCES ... J Status, K Remark)
        cs, ca, ct, cn, ce, cst, cr = 3, 5, 6, 7, 8, 9, 10
        hi = next((i - 1 for i, r in enumerate(rows) if len(r) > 3 and str(r[1]).strip().upper().startswith('TOL')), None)
        if hi is None: return []
    else:
        h = [str(x).strip().upper() for x in rows[hi]]
        col = lambda n: h.index(n) if n in h else None
        cs, ca, ct, cn, ce, cst, cr = (col(n) for n in ('SHOP CODE', 'APPOINT_DAY', 'TM_KEY_DAY', 'ASSET_NUM', 'SALE_REPRESENT', 'STATUS', 'REMARK'))
    g = lambda r, i: ('' if i is None or i >= len(r) or r[i] is None else r[i])
    sval = lambda v: str(int(v)) if isinstance(v, float) and v == int(v) else str(v).strip()
    out = []
    for r in rows[hi + 1:]:
        shop = sval(g(r, cs))
        if shop not in shops: continue
        ap = _date(g(r, ca), month) or f'{month}-{day:02d}'
        out.append([ap, shop, _date(g(r, ct), month), sval(g(r, cn)), sval(g(r, ce)), sval(g(r, cst)) or 'Pending', sval(g(r, cr))])
    return out


def parse_book(book, month, shops):
    """book = {tab name: rows} -> LN rows of the month, tab by tab (as HQ counts them: an order moved to another day is on both days' tabs)"""
    out = []
    for name, rows in book.items():
        m = TAB.match(name)
        if m: out += parse_tab(rows, month, int(m.group(1)), shops)
    return sorted(out, key=lambda r: (r[0], r[1], r[3]))


def fetch_book(s, sid):
    import pandas as pd
    r = s.get(f'https://docs.google.com/spreadsheets/d/{sid}/export', params={'format': 'xlsx'}, timeout=180); r.raise_for_status()
    xl = pd.read_excel(io.BytesIO(r.content), sheet_name=None, header=None, dtype=object)
    return {n: [[('' if (isinstance(x, float) and x != x) else x) for x in row] for row in df.itertuples(index=False)] for n, df in xl.items()}


def update(s, shops):
    """fetch every configured month's file (current and previous month only) -> True when the stored rows changed"""
    st = load(); st.setdefault('files', {}); [st['files'].setdefault(k, v) for k, v in FILES.items()]
    now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
    cur = now.strftime('%Y-%m'); prev = (now.replace(day=1) - datetime.timedelta(days=1)).strftime('%Y-%m')
    changed = False
    for month, sid in sorted(st['files'].items()):
        if month not in (cur, prev) and month in st.get('rows', {}): continue
        try: rows = parse_book(fetch_book(s, sid), month, set(shops))
        except Exception as e: print(f'tol_install: WARNING {month}:', repr(e)[:300]); continue
        if rows != st.setdefault('rows', {}).get(month):
            st['rows'][month] = rows; changed = True
        print(f'tol_install: {month}: {len(rows)} Lower North orders, {sum(r[5] == "Connected" for r in rows)} connected')
    if changed:
        st['asof'] = now.strftime('%Y-%m-%d %H:%M')
        json.dump(st, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    return changed


def for_page(y0):
    """[[appoint day key, shop, register day key or 0, emp, status, remark], ...] + asof, for ln.py"""
    st = load(); k = lambda d: (datetime.date.fromisoformat(d) - datetime.date(y0, 1, 1)).days + 1 if d else 0
    rows = [[k(r[0]), r[1], k(r[2]), r[4], r[5], r[6]] for m in sorted(st.get('rows', {})) for r in st['rows'][m] if r[0]]
    return {'asof': st.get('asof', ''), 'rows': rows}
