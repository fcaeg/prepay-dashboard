"""Staff status from HQ's monthly manpower report (Nami 9 Dec 2026: "Final Manpower_<mmyyyy>_<d.m.yyyy>Sent <d.m.yyyy>.xlsx",
sheet REPORT_MANPOWER_WW: one row per person x shop with STATUS, RESIGN_DT, FLAG_LEAVE / LEAVE_LIST + START_DATE / END_DATE,
HIRE_DT / NEW_COMER_START_DT, EFF_START_DT / EFF_END_DT). The HR headcount workbook stays the roster (state/manpower.csv); this file only
adds who is on leave, who resigned and who is new, for the Lower North pages (/ln/ and /ln/summary/):
  - days on leave, days from the resign date and days before the start date become days off (same as the schedule sheet), so those
    people leave the No Sale lists on those days;
  - people who resigned before the current month leave the roster (PDT head counts, staff tables);
  - a tag per person (ลาคลอด ถึง ..., ลาออก ..., ใหม่ เริ่ม ...) shown next to the name.
state/mp_status.json = {"file", "asof", "month", "emps": {emp: {"st", "resign", "leave": [type, from, to] | null, "start", "newcomer", "shop", "role"}}}
(no names; dates YYYY-MM-DD). A newer report replaces the older one."""
import datetime, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'mp_status.json')
TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
LEAVE = [(r'matern|คลอด', 'ลาคลอด'), (r'sick|ป่วย', 'ลาป่วย'), (r'flp', 'ลา FLP'), (r'ordain|บวช', 'ลาบวช'), (r'milit|ทหาร', 'ลาทหาร')]
NEW_DAYS = 60  # "ใหม่" = started within 60 days of the report date

def is_report(fp):
    import openpyxl
    try:
        wb = openpyxl.load_workbook(fp, read_only=True)
        for ws in wb.worksheets:
            hdr = [str(v or '').strip() for v in next(ws.iter_rows(max_row=1, values_only=True), [])]
            if 'EMP_ID' in hdr and 'STATUS' in hdr and 'SHOP_CODE' in hdr: return ws.title
    except Exception: return None
    return None

def _d(v):
    if v in (None, '') or (isinstance(v, float) and v != v): return ''
    if isinstance(v, (datetime.date, datetime.datetime)): return v.strftime('%Y-%m-%d')
    s = str(v).strip(); m = re.match(r'(\d{4})-(\d{2})-(\d{2})', s)
    return f'{m.group(1)}-{m.group(2)}-{m.group(3)}' if m else ''

def _asof(name):
    """'... 1.12.2026Sent 8.12.2026.xlsx' -> '2026-12-08' (the date after "Sent", else the last d.m.yyyy, else today)"""
    m = re.search(r'sent\D*(\d{1,2})[._-](\d{1,2})[._-](\d{4})', name, re.I)
    g = m.groups() if m else (re.findall(r'(\d{1,2})\.(\d{1,2})\.(\d{4})', name) or [None])[-1]
    if not g: return datetime.date.today().isoformat()
    d, mo, y = map(int, g); y = y - 543 if y > 2500 else y
    return f'{y}-{mo:02d}-{d:02d}'

def merge(fp, name=None):
    import pandas as pd
    sheet = is_report(fp)
    if not sheet: raise ValueError('not a REPORT_MANPOWER_WW file: ' + os.path.basename(name or fp))
    d = pd.read_excel(fp, sheet_name=sheet, dtype=object)
    s = lambda v: '' if v is None or (isinstance(v, float) and v != v) else str(v).strip()
    emps = {}
    for r in d.itertuples(index=False):
        r = r._asdict(); e = s(r.get('EMP_ID'))
        if not e: continue
        o = emps.get(e)
        # one row per person x shop: keep the row of a real shop (8-digit code) and the latest effective start
        shop = s(r.get('SHOP_CODE')); real = bool(re.fullmatch(r'\d{8}', shop))
        if o and (o['_real'] and not real): continue
        lv = s(r.get('LEAVE_LIST')) or ('ลา' if s(r.get('FLAG_LEAVE')) == 'Y' else '')
        lab = next((l for rx, l in LEAVE if re.search(rx, lv, re.I)), lv)
        emps[e] = {'st': s(r.get('STATUS')), 'resign': _d(r.get('RESIGN_DT')), 'leave': [lab, _d(r.get('START_DATE')), _d(r.get('END_DATE'))] if lv else None,
                   'start': _d(r.get('EFF_START_DT')), 'newcomer': _d(r.get('NEW_COMER_START_DT')) or _d(r.get('HIRE_DT')), 'shop': shop if real else '',
                   'role': s(r.get('EMP_TYPE2')), '_real': real}
    for o in emps.values(): o.pop('_real', None)
    starts = sorted(o['start'] for o in emps.values() if o['start'])
    month = starts[len(starts) // 2][:7] if starts else ''
    out = {'file': os.path.basename(name or fp), 'asof': _asof(os.path.basename(name or fp)), 'month': month, 'emps': emps}
    json.dump(out, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    n = lambda f: sum(1 for o in emps.values() if f(o))
    print(f"manpower status: {len(emps)} people, month {month}, as of {out['asof']} · leave {n(lambda o: o['leave'])} · resigned {n(lambda o: o['resign'])} · inactive {n(lambda o: o['st'] != 'ACTIVE')}")
    return out

def _lab(iso):
    if not iso: return ''
    y, m, d = map(int, iso.split('-')); return f'{d} {TH[m - 1]} {str(y + 543)[2:]}'

def for_page(y0, months, emps):
    """-> {'asof', 'file', 'tag': {emp: [label, detail]}, 'off': {day key: {emp: code}}, 'types': {code: 'ลา'}, 'gone': [emps]} for the
    given months ('YYYY-MM', the page's current month last) and people; day key = day number in year y0"""
    if not os.path.exists(FP): return None
    st = json.load(open(FP, encoding='utf-8')); E = st.get('emps', {})
    first = min(months); last = max(months); y, m = map(int, last.split('-'))
    d0 = datetime.date(*map(int, (first + '-01').split('-'))); d1 = datetime.date(y + (m == 12), m % 12 + 1, 1) - datetime.timedelta(days=1)
    cur0 = datetime.date(y, m, 1); asof = datetime.date.fromisoformat(st['asof']) if st.get('asof') else cur0
    key = lambda d: (d - datetime.date(y0, 1, 1)).days + 1
    tag, off, gone, types = {}, {}, [], {}
    def mark(e, a, b, code):
        a = max(a, d0); b = min(b, d1); types[code] = 'ลา'
        while a <= b: off.setdefault(key(a), {})[e] = code; a += datetime.timedelta(days=1)
    for e in emps:
        o = E.get(e)
        if not o: continue
        if o.get('resign'):
            r = datetime.date.fromisoformat(o['resign'])
            tag[e] = ['ลาออก', f"ลาออก {_lab(o['resign'])}"]; mark(e, r, d1, 'ลาออก')
            if r <= cur0: gone.append(e)
            continue
        if o.get('leave') and o['leave'][1]:
            a = datetime.date.fromisoformat(o['leave'][1]); b = datetime.date.fromisoformat(o['leave'][2]) if o['leave'][2] else d1
            if b >= d0:
                tag[e] = [o['leave'][0], f"{o['leave'][0]} {_lab(o['leave'][1])} – {_lab(o['leave'][2]) if o['leave'][2] else 'ไม่ระบุ'}"]
                mark(e, a, b, o['leave'][0])
        nc = o.get('newcomer')
        if nc:
            s0 = datetime.date.fromisoformat(nc)
            if s0 > d0: mark(e, d0, s0 - datetime.timedelta(days=1), 'ยังไม่เริ่มงาน')
            if (asof - s0).days <= NEW_DAYS and e not in tag: tag[e] = ['ใหม่', f'พนักงานใหม่ เริ่ม {_lab(nc)}']
    return {'asof': st.get('asof', ''), 'file': st.get('file', ''), 'month': st.get('month', ''), 'tag': tag, 'off': off, 'types': types, 'gone': gone}

if __name__ == '__main__':
    import sys
    for f in sys.argv[1:]: merge(f)
