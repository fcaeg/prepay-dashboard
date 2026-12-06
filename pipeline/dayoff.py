"""Staff days off for the /ln/ page (Nami 6 Dec 2026).

Source: Nami's Google Sheet "LN ตารางงานพนักงาน (วันหยุด) Lower North" (Drive folder POS Sale Report (TSM) / ตารางงานพนักงาน, so the
service account can read it through the folder). One tab per shop in the layout of Nami's Excel template (branches edit their own tab),
an Area summary tab, and the tab DB_Dashboard (gid 901): one row per staff member of every shop tab, built by a formula:
  shop | emp | role | name | nick | year | month | day 1 .. day 31 (shift code of the day) | | | code | type
The last two columns hold every code of the sheet's code tabs with its type: ทำงาน / Visit (working) or หยุด / ลา / ชดทั้งวัน (off).

state/ln_dayoff.json = {"sheet": id, "gid": 901, "asof": "...", "types": {code: type}, "rows": {"YYYY-MM": [[day, shop, emp, code], ...]},
                        "staff": {"YYYY-MM": {emp: shop}}}
rows keeps only the days a person is off (type not ทำงาน / Visit); staff = everyone on the month's schedule.
A month is replaced by each fetch that has rows of that month; months the sheet no longer holds stay as last seen."""
import csv, datetime, io, json, os

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'ln_dayoff.json')
SHEET = '1sp1Z831fvnCGdM_ksLW9chKJJd-tuTcb41-h7dF8VN8'; GID = 901
WORK = {'ทำงาน', 'Visit'}


def load():
    if os.path.exists(FP): return json.load(open(FP, encoding='utf-8'))
    return {'sheet': SHEET, 'gid': GID, 'asof': '', 'types': {}, 'rows': {}, 'staff': {}}


def parse(rows):
    """CSV rows of DB_Dashboard -> (types, {month: off rows}, {month: {emp: shop}})"""
    if not rows or [c.strip() for c in rows[0][:2]] != ['shop', 'emp']: raise ValueError(f'unexpected header: {rows[0][:4] if rows else "empty"}')
    h = [c.strip() for c in rows[0]]; ci, ct = h.index('code'), h.index('type')
    types = {}
    for r in rows[1:]:
        c = r[ci].strip() if len(r) > ci else ''
        if c and c not in types: types[c] = r[ct].strip() if len(r) > ct else ''
    off, staff = {}, {}
    for r in rows[1:]:
        shop, emp = r[0].strip(), r[1].strip()
        if not shop or not emp: continue
        try: y, m = int(float(r[5])), int(float(r[6]))
        except (ValueError, IndexError): continue
        month = f'{y:04d}-{m:02d}'; staff.setdefault(month, {})[emp] = shop
        for d in range(1, 32):
            code = r[6 + d].strip() if len(r) > 6 + d else ''
            if not code: continue
            try: datetime.date(y, m, d)
            except ValueError: continue
            if types.get(code, 'ทำงาน') not in WORK: off.setdefault(month, []).append([d, shop, emp, code])
    return types, off, staff


def update(s):
    """fetch the DB tab (CSV export with the service-account session) -> True when the stored data changed"""
    st = load()
    r = s.get(f"https://docs.google.com/spreadsheets/d/{st.get('sheet') or SHEET}/export", params={'format': 'csv', 'gid': st.get('gid', GID)}, timeout=120)
    r.raise_for_status()
    types, off, staff = parse(list(csv.reader(io.StringIO(r.content.decode('utf-8-sig')))))
    new = dict(st, types=types, rows=dict(st.get('rows', {})), staff=dict(st.get('staff', {})))
    for month in staff:
        new['rows'][month] = sorted(off.get(month, [])); new['staff'][month] = staff[month]
    n = sum(len(v) for v in off.values())
    print(f'dayoff: {sum(len(v) for v in staff.values())} staff on the schedule, {n} days off ({", ".join(sorted(staff)) or "no month"})')
    if {k: new[k] for k in ('types', 'rows', 'staff')} == {k: st.get(k) for k in ('types', 'rows', 'staff')}: return False
    new['asof'] = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m-%d %H:%M')
    json.dump(new, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    return True


def for_page(y0):
    """{'asof', 'types', 'off': {day key: {emp: code}}, 'staff': {month: [emps]}} for ln.py (day key = day number in year y0)"""
    st = load(); off = {}
    for month, rows in st.get('rows', {}).items():
        y, m = map(int, month.split('-'))
        for d, shop, emp, code in rows:
            k = (datetime.date(y, m, d) - datetime.date(y0, 1, 1)).days + 1
            off.setdefault(k, {})[emp] = code
    return {'asof': st.get('asof', ''), 'types': st.get('types', {}), 'off': off, 'staff': {m: sorted(v) for m, v in st.get('staff', {}).items()}}


if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1:   # local test: python pipeline/dayoff.py <DB_Dashboard.csv>
        t, o, s = parse(list(csv.reader(open(sys.argv[1], encoding='utf-8-sig'))))
        print(len(t), 'codes ·', {m: len(v) for m, v in s.items()}, 'staff ·', {m: len(v) for m, v in o.items()}, 'days off')
