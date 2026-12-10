"""Loans (สินเชื่อ) for the Lower North Summary page, Analysis tab (Nami 9 Dec 2026).

Source: HQ monthly files "ไม่มีสินเชื่อ_<type>_<yyyymm>.xlsx", one per loan type (Ufund, SG Finance, SF Finance, S-Leasing), dropped into
the sales Drive inbox (drive_sync kind 'loan' -> update.py --loan -> merge_file). Each file has five sheets:
  สรุปตาม Area                      Area | shops | shops with loans | shops sold-but-no-loan | shops no sale | staff | staff with loans | staff sold-but-no-loan | staff no sale
  สาขาขายได้ แต่ไม่ทำสินเชื่อ          shop | Area | Shop Type | Transactions | Used <type> | staff in shop | staff sold-but-no-loan
  สาขาขายไม่ได้                       shop | Area | Shop Type | last sale | staff in shop | staff no sale
  พนักงานขายได้ แต่ไม่ทำสินเชื่อ         emp | name | position | shop | Area | moved note | Transactions | Used <type>
  พนักงานขายไม่ได้                    emp | name | position | shop | Area | moved note | shop Transactions | shop Used <type>
The files list only the gaps: a shop / person that is in no list did the loan. Every Area's summary row is kept (averages for
Lower North / UPC I / nationwide); the lists keep Lower North rows only.

state/ln_loan.json = {"months": {"YYYY-MM": {type: {"file", "at", "areas": {area: [8 numbers]},
                       "shop_no": [[shop, type, trans, used, staff, staff_no]], "shop_none": [[shop, type, last, staff, staff_none]],
                       "staff_no": [[emp, name, role, shop, trans, used]], "staff_none": [[emp, name, role, shop, shop_trans, shop_used]]}}}}
A newer file of the same type and month replaces the old one."""
import datetime, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'ln_loan.json')
TYPES = [('Ufund', r'u[ _-]?fund'), ('SG Finance', r'sg[ _-]?finance'), ('SF Finance', r'sf[ _-]?finance'), ('S-Leasing', r's[ _-]?leasing')]
LN = 'Lower North'
UPC1 = ('Central Northeast', 'Lower North', 'Lower Northeast', 'Upper North', 'Upper Northeast')

def name_info(name):
    """'ไม่มีสินเชื่อ_SG_Finance_202612.xlsx' -> ('SG Finance', '2026-12'); None if not a loan file"""
    n = os.path.basename(name).lower()
    m = re.search(r'(20\d{2})(0[1-9]|1[0-2])(?!\d)', n)
    t = next((t for t, rx in TYPES if re.search(rx, n)), None)
    return (t, f'{m.group(1)}-{m.group(2)}') if t and m else None

def is_loan(name):
    n = name.lower()
    return n.endswith(('.xlsx', '.xlsm')) and ('สินเชื่อ' in n or 'loan' in n) and name_info(name) is not None

def _num(v):
    try: return float(v) if v not in (None, '') else 0
    except (TypeError, ValueError): return 0

def _s(v): return '' if v is None else str(v).strip()

def merge_file(fp, name=None):
    import openpyxl
    info = name_info(name or fp)
    if not info: raise ValueError('loan file name needs the type (Ufund / SG Finance / SF Finance / S-Leasing) and yyyymm: ' + os.path.basename(fp))
    typ, month = info
    wb = openpyxl.load_workbook(fp, read_only=True, data_only=True)
    out = {'file': os.path.basename(name or fp), 'at': datetime.datetime.now().strftime('%Y-%m-%d %H:%M'), 'areas': {},
           'shop_no': [], 'shop_none': [], 'staff_no': [], 'staff_none': []}
    for ws in wb.worksheets:
        rows = [r for r in ws.iter_rows(values_only=True)]
        if not rows: continue
        hdr = [_s(h) for h in rows[0]]; t = ws.title.strip()
        col = lambda *names: next((hdr.index(h) for h in names if h in hdr), None)
        body = [r for r in rows[1:] if any(v not in (None, '') for v in r)]
        if 'สรุป' in t:
            for r in body:
                if _s(r[0]): out['areas'][_s(r[0])] = [_num(v) for v in r[1:9]]
            continue
        ai = col('Area')
        if ai is None: continue
        body = [r for r in body if _s(r[ai]) == LN]
        if t.startswith('สาขา') and 'ไม่ทำ' in t:
            out['shop_no'] = [[_s(r[0]), _s(r[2]), _num(r[3]), _num(r[4]), _num(r[5]), _num(r[6])] for r in body]
        elif t.startswith('สาขา'):
            out['shop_none'] = [[_s(r[0]), _s(r[2]), _s(r[3]), _num(r[4]), _num(r[5])] for r in body]
        elif t.startswith('พนักงาน') and 'ไม่ทำ' in t:
            out['staff_no'] = [[_s(r[0]), _s(r[1]), _s(r[2]), _s(r[3]), _num(r[6]), _num(r[7])] for r in body]
        elif t.startswith('พนักงาน'):
            out['staff_none'] = [[_s(r[0]), _s(r[1]), _s(r[2]), _s(r[3]), _num(r[6]), _num(r[7])] for r in body]
    if LN not in out['areas']: raise ValueError('no "สรุปตาม Area" row for Lower North in ' + os.path.basename(fp))
    st = json.load(open(FP, encoding='utf-8')) if os.path.exists(FP) else {'months': {}}
    st['months'].setdefault(month, {})[typ] = out
    json.dump(st, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    a = out['areas'][LN]
    print(f'loan: {typ} {month} · LN shops with loans {a[1]:.0f}/{a[0]:.0f}, staff {a[5]:.0f}/{a[4]:.0f} · lists {len(out["shop_no"])}/{len(out["shop_none"])}/{len(out["staff_no"])}/{len(out["staff_none"])}')
    return typ, month

_key = lambda s: re.sub(r'[^0-9a-z(]', '', re.sub(r'^(true\s*(move\s*)?shop|kiosk)\s+', '', s.lower()))

def for_page(shops):
    """state -> page data: {"types": [...], "upc1": [...], "months": {m: {type: {areas, shop_no, shop_none, staff_no, staff_none}}}};
    shop names are replaced by the page's shop codes (name match without the 'True Shop' prefix; unknown names keep the text)"""
    if not os.path.exists(FP): return None
    st = json.load(open(FP, encoding='utf-8'))
    code = {_key(s['name']): s['c'] for s in shops}
    out = {'types': [t for t, _ in TYPES], 'upc1': list(UPC1), 'months': {}}
    for m, by in sorted(st.get('months', {}).items()):
        o = out['months'][m] = {}
        for t, x in by.items():
            fix = lambda L, i: [r[:i] + [code.get(_key(r[i]), r[i])] + r[i + 1:] for r in L]
            o[t] = {'areas': x['areas'], 'shop_no': fix(x['shop_no'], 0), 'shop_none': fix(x['shop_none'], 0),
                    'staff_no': fix(x['staff_no'], 3), 'staff_none': fix(x['staff_none'], 3), 'file': x.get('file'), 'at': x.get('at')}
    return out

if __name__ == '__main__':
    import sys
    for f in sys.argv[1:]: merge_file(f)
