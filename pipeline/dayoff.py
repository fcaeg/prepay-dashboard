"""Staff days off for the /ln/ page (Nami 6 Dec 2026).

Source: Nami's Google Sheet "LN ตารางงานพนักงาน (วันหยุด) Lower North" (Drive folder POS Sale Report (TSM) / ตารางงานพนักงาน, so the
service account can read it through the folder). One tab per shop in the layout of Nami's Excel template (branches edit their own tab),
an Area summary tab, and the tab DB_Dashboard (gid 901): one row per staff member of every shop tab, built by a formula:
  shop | emp | role | name | nick | year | month | day 1 .. day 31 (shift code of the day) | | | code | type
The last two columns hold every code of the sheet's code tabs with its type: ทำงาน / Visit (working) or หยุด / ลา / ชดทั้งวัน (off).

state/ln_dayoff.json = {"sheet": id, "gid": 901, "asof": "...", "types": {code: type}, "rows": {"YYYY-MM": [[day, shop, emp, code], ...]},
                        "staff": {"YYYY-MM": {emp: shop}}}
rows keeps only the days a person is off (type not ทำงาน / Visit); staff = everyone on the month's schedule.
A month is replaced by each fetch that has rows of that month; months the sheet no longer holds stay as last seen.

Schedule files (Nami 6 Dec 2026): an Excel / Google Sheet whose name has "ตารางงาน" dropped into the sales Drive inbox
(drive_sync kind 'lnsched' -> update.py --ln-schedule -> merge_file). Any layout with a header row holding "ID พนักงาน" and one column
per day (dates, 1..31 or the template's DATE() formulas) works: one branch tab, a whole Area in one sheet (the Upper North "ตารางงานรวม"
layout: branch header rows, staff rows, grey count rows), or several tabs. Code types come from the file's "รหัสกะ" tab (รหัส / ประเภท),
else the sheet's codes, else DEFAULT. Only Lower North staff are kept (HR roster area, or on the Google Sheet).
Per month and person the newest schedule wins: a dropped file beats the Google Sheet row until that row is edited again
(state keeps the raw schedules: "sheet" = {month: {emp: [shop, first seen, {day: code}]}}, "files" = {month: {emp: [shop, at, {day: code}, file]}},
"ftypes" = {file: {code: type}}; "rows" / "staff" / "types" / "work" = the merged result the page reads; "work" = {month: {emp: {day: code}}} of the working days and
"info" = {emp: [role, name]} as typed in the sheet, both for the Staff No Sale board, Nami 2 Jan 2027)."""
import csv, datetime, io, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__)); FP = os.path.join(HERE, 'state', 'ln_dayoff.json')
SHEET = '1sp1Z831fvnCGdM_ksLW9chKJJd-tuTcb41-h7dF8VN8'; GID = 901
CODE_GIDS = [2092814211, 1862762446]  # tabs รหัสกะ / รหัสสาขา Visit (code, meaning, hours, type)
WORK = {'ทำงาน', 'Visit'}
DEFAULT = {'H': 'หยุด', 'PH': 'หยุด', 'N': 'หยุด', 'V': 'ลา', 'V*': 'ลา', 'S': 'ลา', 'L': 'ลา', 'B': 'ลา', 'P': 'ชดทั้งวัน'}
LN_AREA = 'UPC - Lower North'


def load():
    if os.path.exists(FP): return json.load(open(FP, encoding='utf-8'))
    return {'sheet_id': SHEET, 'gid': GID, 'asof': '', 'types': {}, 'rows': {}, 'staff': {}}


def now():
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m-%d %H:%M')


def parse(rows, full=False):
    """CSV rows of DB_Dashboard -> (types, {month: off rows}, {month: {emp: shop}}) (+ {month: {emp: [shop, {day: code}]}} with full)"""
    if not rows or [c.strip() for c in rows[0][:2]] != ['shop', 'emp']: raise ValueError(f'unexpected header: {rows[0][:4] if rows else "empty"}')
    h = [c.strip() for c in rows[0]]; ci, ct = h.index('code'), h.index('type')
    types = {}
    for r in rows[1:]:
        c = r[ci].strip() if len(r) > ci else ''
        if c and c not in types: types[c] = r[ct].strip() if len(r) > ct else ''
    off, staff, sched = {}, {}, {}
    for r in rows[1:]:
        shop, emp = r[0].strip(), r[1].strip()
        if not shop or not emp: continue
        try: y, m = int(float(r[5])), int(float(r[6]))
        except (ValueError, IndexError): continue
        month = f'{y:04d}-{m:02d}'; staff.setdefault(month, {})[emp] = shop; codes = sched.setdefault(month, {}).setdefault(emp, [shop, {}])[1]
        for d in range(1, 32):
            code = r[6 + d].strip() if len(r) > 6 + d else ''
            if not code: continue
            try: datetime.date(y, m, d)
            except ValueError: continue
            codes[str(d)] = code
            if type_of(code, types) not in WORK: off.setdefault(month, []).append([d, shop, emp, code])
    return (types, off, staff, sched) if full else (types, off, staff)


def type_of(code, *maps):
    for mp in maps:
        if code in mp: return mp[code]
    return DEFAULT.get(code.upper(), 'ทำงาน')


def merge(st):
    """st['sheet'] + st['files'] -> st['rows'] / st['staff'] / st['types'] (per month and person the newest non-empty schedule wins)"""
    types = dict(st.get('stypes', {}))
    for ft in st.get('ftypes', {}).values():
        for c, t in ft.items(): types.setdefault(c, t)
    rows, staff, work = {}, {}, {}
    for month in sorted(set(st.get('sheet', {})) | set(st.get('files', {}))):
        y, m = map(int, month.split('-')); best = {}
        for emp, (shop, at, codes) in st.get('sheet', {}).get(month, {}).items():
            staff.setdefault(month, {})[emp] = shop
            if any(codes.values()): best[emp] = (at, shop, codes, st.get('stypes', {}), {})
        for emp, (shop, at, codes, fn, *_) in st.get('files', {}).get(month, {}).items():
            staff.setdefault(month, {}).setdefault(emp, shop)
            if any(codes.values()) and (emp not in best or at > best[emp][0]): best[emp] = (at, shop, codes, st.get('ftypes', {}).get(fn, {}), st.get('stypes', {}))
        out = []
        for emp, (at, shop, codes, tm, tm2) in best.items():
            for d, code in codes.items():
                try: datetime.date(y, m, int(d))
                except ValueError: continue
                if not code: continue
                if type_of(code, tm, tm2) in WORK: work.setdefault(month, {}).setdefault(emp, {})[d] = code
                else: out.append([int(d), staff[month].get(emp, shop), emp, code])
        rows[month] = sorted(out)
    st['rows'], st['staff'], st['types'], st['work'] = rows, staff, types, work
    return st


def save(st):
    json.dump(st, open(FP, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)


def view(st):
    return {k: st.get(k) for k in ('types', 'rows', 'staff', 'work', 'info')}


def update(s):
    """fetch the DB tab (CSV export with the service-account session) -> True when the stored data changed"""
    st = load(); before = view(st); st0_codes = st.get('lncodes')
    r = s.get(f"https://docs.google.com/spreadsheets/d/{st.get('sheet_id') or SHEET}/export", params={'format': 'csv', 'gid': st.get('gid', GID)}, timeout=120)
    r.raise_for_status()
    sheet_rows = list(csv.reader(io.StringIO(r.content.decode('utf-8-sig'))))
    types, off, staff, sched = parse(sheet_rows, full=True)
    old = st.get('sheet') if isinstance(st.get('sheet'), dict) else None; t = now(); new = dict(old or {})
    for month, emps in sched.items():
        new[month] = {}
        for emp, (shop, codes) in emps.items():
            prev = (old or {}).get(month, {}).get(emp)
            new[month][emp] = [shop, prev[1] if prev and prev[0] == shop and prev[2] == codes else ('' if old is None else t), codes]
    st.update(sheet_id=SHEET, sheet=new, stypes=types)
    st['info'] = {**st.get('info', {}), **{x[1].strip(): [x[2].strip(), x[3].strip()] for x in sheet_rows[1:] if len(x) > 3 and x[1].strip() and x[3].strip()}}
    try:
        ln = {}
        for g in CODE_GIDS:
            rc = s.get(f"https://docs.google.com/spreadsheets/d/{SHEET}/export", params={'format': 'csv', 'gid': g}, timeout=60); rc.raise_for_status()
            for c, v in code_table(list(csv.reader(io.StringIO(rc.content.decode('utf-8-sig'))))).items(): ln.setdefault(c, v)
        if ln: st['lncodes'] = ln
    except Exception as e: print('dayoff: code tabs not read', repr(e)[:200])
    merge(st)
    n = sum(len(v) for v in off.values())
    print(f'dayoff: {sum(len(v) for v in staff.values())} staff on the schedule, {n} days off in the sheet ({", ".join(sorted(staff)) or "no month"})')
    if view(st) == before and old is not None and new == old and st.get('lncodes') == st0_codes: return False
    if view(st) != before: st['asof'] = t
    save(st)
    return view(st) != before


# ---------- schedule files from the Drive inbox
TH_MON = ['ม.ค', 'ก.พ', 'มี.ค', 'เม.ย', 'พ.ค', 'มิ.ย', 'ก.ค', 'ส.ค', 'ก.ย', 'ต.ค', 'พ.ย', 'ธ.ค']
TH_FULL = ['มกรา', 'กุมภา', 'มีนา', 'เมษา', 'พฤษภา', 'มิถุนา', 'กรกฎา', 'สิงหา', 'กันยา', 'ตุลา', 'พฤศจิกา', 'ธันวา']
EN_MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']


def month_of(text):
    """'Nov' / 'November' / 'พ.ย.' / 'พฤศจิกายน' / 11 -> 11 (None if not found)"""
    if isinstance(text, (int, float)) and 1 <= int(text) <= 12: return int(text)
    t = str(text or '').strip().lower()
    if re.fullmatch(r'\d{1,2}(\.0)?', t) and 1 <= int(float(t)) <= 12: return int(float(t))
    for i, k in enumerate(TH_FULL):
        if k in t: return i + 1
    for i, k in enumerate(TH_MON):
        if k in t: return i + 1
    m = re.search(r'(?<![a-z])(' + '|'.join(EN_MON) + r')[a-z]*', t)
    return EN_MON.index(m.group(1)) + 1 if m else None


def year_of(v):
    try: y = int(float(str(v).strip()))
    except (TypeError, ValueError): return None
    if y > 2400: y -= 543
    return y if 2000 <= y <= 2100 else None


def emp_id(v):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): v = int(v)
    e = str(v).strip().lstrip("'").strip()
    if re.fullmatch(r'\d{1,7}', e): e = e.zfill(8)
    return e if re.fullmatch(r'[0-9A-Za-z]{6,10}', e) and re.search(r'\d{4}', e) else ''


def code_of(v):
    if v is None: return ''
    if isinstance(v, float) and v.is_integer(): v = int(v)
    if isinstance(v, (datetime.date, datetime.time)): return ''
    c = str(v).strip()
    return '' if c.startswith('=') else c


def day_of(v):
    """header cell of a day column -> day of month (None if not a day column)"""
    if isinstance(v, datetime.datetime) or isinstance(v, datetime.date): return v.day
    if isinstance(v, (int, float)) and float(v).is_integer() and 1 <= v <= 31: return int(v)
    t = str(v or '').strip()
    if re.fullmatch(r'\d{1,2}', t) and 1 <= int(t) <= 31: return int(t)
    m = re.findall(r'DATE\([^()]*?,\s*(\d{1,2})\)', t, re.I)  # the template's =IF(1<=DAY(EOMONTH(..)),DATE($B$2,$D$2,1),"")
    return int(m[-1]) if m else None


def norm(v):
    return re.sub(r'\s+', '', str(v or '')).lower()


def code_table(rows):
    """rows of a code tab (header row with รหัส) -> {code: [meaning, time, type]}"""
    out = {}; hit = None
    for i, r in enumerate(rows[:12]):
        h = [norm(x) for x in r]
        if 'รหัส' in h: hit = (i, h); break
    if not hit: return out
    i, h = hit; cc = h.index('รหัส')
    cm = next((k for k, x in enumerate(h) if x.startswith(('ความหมาย', 'สาขา', 'กิจกรรม'))), None)
    ctm = next((k for k, x in enumerate(h) if x.startswith('เวลา')), None)
    ct = next((k for k, x in enumerate(h) if x.startswith('ประเภท')), None)
    get = lambda r, k: (str(r[k]).strip() if k is not None and k < len(r) and r[k] is not None else '')
    for r in rows[i + 1:]:
        c = code_of(r[cc] if cc < len(r) else None)
        if c and c not in out: out[c] = [get(r, cm), get(r, ctm), get(r, ct)]
    return out


def tkey(t):
    """'10.00 - 20.00' / '10:00-20:00' -> '1000-2000' ('' if not a time range)"""
    m = re.findall(r'(\d{1,2})[.:](\d{2})', str(t or ''))
    return '-'.join(f'{int(a):02d}{b}' for a, b in m[:2]) if len(m) >= 2 else ''


SYN = {'L': 'S', 'N': 'H', 'OFF': 'H', 'หยุด': 'H', 'ลาป่วย': 'S', 'ลากิจ': 'B', 'ลาพักร้อน': 'V'}


def normalize(code, finfo, ln):
    """a file's shift code -> the template's code (ln = {code: [meaning, time, type]} of the schedule sheet). Unknown codes stay as they are."""
    if not ln: return code
    c = re.sub(r'\s+', '', code).upper()
    fi = finfo.get(code) or finfo.get(c) or finfo.get(c.rstrip('*'))
    if fi and tkey(fi[1]):  # the file's own hours for this code decide (branch templates may number shifts differently)
        if code in ln and tkey(ln[code][1]) == tkey(fi[1]): return code
        k = next((k for k, v in ln.items() if tkey(v[1]) == tkey(fi[1])), None)
        if k: return k
    if code in ln: return code
    for k in (c, c.rstrip('*')):
        if k in ln: return k
        if k in SYN and SYN[k] in ln: return SYN[k]
    fm, ft, fty = (finfo.get(code) or finfo.get(c) or finfo.get(c.rstrip('*')) or ['', '', ''])
    fty = fty or DEFAULT.get(c.rstrip('*'), '')
    for tt in (ft, code):  # same working hours (the code tab's hours, or hours typed as the code)
        if tkey(tt):
            k = next((k for k, v in ln.items() if tkey(v[1]) == tkey(tt)), None)
            if k: return k
    if fm:  # same meaning (prefer a code without fixed hours)
        ks = [k for k, v in ln.items() if norm(v[0]) == norm(fm) and (not fty or v[2] == fty or fty == 'Meeting')]
        if ks: return sorted(ks, key=lambda k: bool(ln[k][1].strip(' -')))[0]
    m = norm(fm)
    pick = lambda *ks: next((k for k in ks if k in ln), code)
    if not fty:  # English legends of older templates
        if 'nationalday' in m or 'publicholiday' in m: return pick('PH')
        if 'holiday' in m or 'dayoff' in m: return pick('H')
        if 'vacation' in m or 'annual' in m: return pick('V')
        if 'sick' in m or 'leave' in m: return pick('S')
        if 'allday' in m: return pick('A3', 'A1')
    if fty == 'หยุด': return pick('H')
    if fty == 'ลา': return pick('S') if 'ป่วย' in m else pick('B') if 'กิจ' in m else pick('V')
    if fty == 'ชดทั้งวัน': return pick('P')
    if fty == 'Meeting' or 'meeting' in m or 'ประชุม' in m: return pick('M')
    if 'train' in m or 'อบรม' in m or 'เทรน' in m: return pick('T')
    if fty in ('ทำงาน', 'Visit') or re.match(r'^\d', c): return pick('A3', 'A1')
    return code


def xls_book(fp):
    """.xls -> an openpyxl workbook holding the cell values (python-calamine reads the old format)"""
    import openpyxl
    from python_calamine import CalamineWorkbook
    cw = CalamineWorkbook.from_path(fp); wb = openpyxl.Workbook(); wb.remove(wb.active)
    for meta in cw.sheets_metadata:
        ws = wb.create_sheet(meta.name[:31])
        if str(getattr(meta, 'visible', 'visible')).lower().endswith(('hidden', 'veryhidden')): ws.sheet_state = 'hidden'
        for row in cw.get_sheet_by_name(meta.name).to_python(skip_empty_area=False):
            ws.append([None if v == '' else v for v in row])
    return wb


def parse_file(fp, name='', info=None):
    """Excel schedule -> (types {code: type}, {month: {emp: [shop, {day: code}, role, name, nick]}}); info gets {code: [meaning, time, type]}"""
    import openpyxl
    if fp.lower().endswith('.xls'): wb = wv = xls_book(fp)  # old Excel format (values only)
    else:
        wb = openpyxl.load_workbook(fp, data_only=False)
        try: wv = openpyxl.load_workbook(fp, data_only=True)
        except Exception: wv = None
    types = {}
    for ws in wb.worksheets:  # code tabs: header row with รหัส + ประเภท
        hit = None
        for r in range(1, min(ws.max_row, 10) + 1):
            h = [norm(ws.cell(r, c).value) for c in range(1, min(ws.max_column, 12) + 1)]
            if 'รหัส' in h and 'ประเภท' in h: hit = (r, h.index('รหัส') + 1, h.index('ประเภท') + 1); break
        if not hit: continue
        r0, cc, ct = hit
        for r in range(r0 + 1, ws.max_row + 1):
            c, t = code_of(ws.cell(r, cc).value), str(ws.cell(r, ct).value or '').strip()
            if c and t and c not in types: types[c] = t
        if info is not None:
            for c, v in code_table([[ws.cell(r, k).value for k in range(1, min(ws.max_column, 12) + 1)] for r in range(r0, ws.max_row + 1)]).items(): info.setdefault(c, v)
    if info is not None:
        for ws in wb.worksheets:
            vs0 = wv[ws.title] if wv else ws
            for row in vs0.iter_rows(min_row=1, max_row=min(vs0.max_row, 300), values_only=True):
                row = list(row)
                for i, v in enumerate(row):
                    m = re.match(r'^\s*([A-Za-z0-9*]{1,4})\s*=\s*(.+)$', str(v or ''))
                    if m: info.setdefault(m.group(1).upper(), ['', '', ''])[0] = info.get(m.group(1).upper(), ['', '', ''])[0] or m.group(2).strip()
                    if i + 1 < len(row) and tkey(row[i + 1]) and code_of(v) and len(code_of(v)) <= 4:
                        x = info.setdefault(code_of(v), ['', '', '']); x[1] = x[1] or str(row[i + 1])
    fy, fm = None, month_of(re.sub(r'[_\-]', ' ', name))
    m = re.search(r'(20\d{2}|25\d{2})', name)
    if m: fy = year_of(m.group(1))
    m = re.search(r'(?<!\d)(20\d{2}|25\d{2})[ ._\-](\d{1,2})(?!\d)', name) or re.search(r'(?<!\d)(\d{1,2})[ ._\-](20\d{2}|25\d{2})(?!\d)', name)
    if m and not fm:
        a, b = m.groups(); fy, fm = (year_of(a), int(b)) if len(a) == 4 else (year_of(b), int(a))
        if not 1 <= fm <= 12: fm = None
    out = {}
    for ws in wb.worksheets:
        if ws.sheet_state != 'visible' or 'แม่แบบ' in ws.title: continue
        vs = wv[ws.title] if wv else ws
        hr = None
        for r in range(1, min(ws.max_row, 20) + 1):
            h = [norm(ws.cell(r, c).value) for c in range(1, min(ws.max_column, 60) + 1)]
            ic = next((i + 1 for i, x in enumerate(h) if x in ('idพนักงาน', 'รหัสพนักงาน', 'empid', 'employeeid', 'id')), None)
            if ic: hr = r; break
        if not hr: continue
        cols = {norm(ws.cell(hr, c).value): c for c in range(1, ws.max_column + 1) if ws.cell(hr, c).value is not None}
        for dr in (hr, hr + 1):  # day numbers in the header row, or the row below it (older shop templates)
            days = {}
            for c in range(ic + 1, ws.max_column + 1):
                d = day_of(vs.cell(dr, c).value)
                if d is None and vs is not ws: d = day_of(ws.cell(dr, c).value)
                if d is not None and d not in days.values(): days[c] = d
            if len(days) >= 28: break
        if len(days) < 28: continue
        dts = [vs.cell(dr, c).value for c in days if isinstance(vs.cell(dr, c).value, (datetime.date, datetime.datetime))]
        # year / month: labels above the header (ปี / เดือน), else dates in the header, else the file name, else this month
        y = mo = None
        for r in range(1, hr):
            for c in range(1, min(ws.max_column, 30) + 1):
                lab = norm(ws.cell(r, c).value)
                if not lab or len(lab) > 20: continue
                nxt = next((vs.cell(r, k).value for k in range(c + 1, c + 4) if vs.cell(r, k).value not in (None, '')), None)
                if lab.startswith('ปี') and y is None: y = year_of(nxt)
                elif lab.startswith('เดือน') and mo is None: mo = month_of(nxt)
        if dts and (y is None or mo is None): y, mo = y or dts[0].year, mo or dts[0].month
        today = datetime.date.today()
        y, mo = y or fy or today.year, mo or fm or today.month
        month = f'{y:04d}-{mo:02d}'
        shop_c = next((c for k, c in cols.items() if k in ('สาขา', 'shop', 'ชื่อสาขา')), None)
        role_c = next((c for k, c in cols.items() if k.startswith(('ตำแหน่ง', 'position'))), None)
        name_c = next((c for k, c in cols.items() if k.startswith('ชื่อ-นามสกุล') or k in ('ชื่อ', 'ชื่อพนักงาน', 'name', 'firstname')), None)
        last_c = next((c for k, c in cols.items() if k in ('lastname', 'นามสกุล')), None)
        nick_c = next((c for k, c in cols.items() if k.startswith('ชื่อเล่น')), None)
        txt = lambda r, c: str(vs.cell(r, c).value or '').strip() if c else ''
        shop0 = ws.title
        for r in range(1, hr):  # LN template: รหัสสาขา label with the code to its right
            for c in range(1, min(ws.max_column, 30) + 1):
                if norm(ws.cell(r, c).value).startswith('รหัสสาขา'):
                    v = next((vs.cell(r, k).value for k in range(c + 1, c + 4) if vs.cell(r, k).value not in (None, '')), None)
                    if v: shop0 = str(v).strip()
        for r in range(hr + 1, ws.max_row + 1):
            e = emp_id(vs.cell(r, ic).value)
            if not e: continue
            codes = {str(d): code_of(vs.cell(r, c).value) for c, d in days.items()}
            codes = {d: c for d, c in codes.items() if c}
            shop = str(vs.cell(r, shop_c).value or '').strip() if shop_c else shop0
            out.setdefault(month, {})[e] = [shop or shop0, codes, txt(r, role_c), (txt(r, name_c) + ' ' + txt(r, last_c)).strip(), txt(r, nick_c)]
    return types, out


def roster():
    """HR roster: emp -> (shop code, area)"""
    fp = os.path.join(HERE, 'state', 'manpower.csv')
    if not os.path.exists(fp): return {}
    return {r['emp']: (r.get('shop', ''), r.get('area', '')) for r in csv.DictReader(open(fp, encoding='utf-8-sig'))}


def merge_file(fp):
    """a schedule file from the Drive inbox -> state (newest wins per month and person).
    Shift codes are changed to the template's codes (normalize); the Apps Script "LN Auto Run" then writes the file's
    schedules into the branch tabs of the Google Sheet (state "files", newer than its last import)."""
    name = os.path.basename(fp); info = {}; types, sched = parse_file(fp, name, info)
    st = load(); hr = roster(); t = now(); ln = st.get('lncodes', {})
    for c, ty in types.items(): info.setdefault(c, ['', '', ty]); info[c][2] = info[c][2] or ty
    onsheet = {e for v in st.get('sheet', {}).values() for e in v}
    files = st.setdefault('files', {}); kept = skipped = 0; cmap = {}; left = {}
    for month, emps in sched.items():
        for emp, (shop, codes, role, nm, nick) in emps.items():
            sh, area = hr.get(emp, ('', ''))
            if emp not in onsheet and area != LN_AREA: skipped += 1; continue
            fixed = {}
            for d, c in codes.items():
                fixed[d] = cmap.setdefault(c, normalize(c, info, ln))
                if ln and fixed[d] not in ln: left[fixed[d]] = types.get(c) or info.get(c, ['', '', ''])[2]
            files.setdefault(month, {})[emp] = [sh or shop, t, fixed, name] + ([role, nm, nick] if emp not in onsheet else []); kept += 1
    if not kept: raise ValueError(f'{name}: no Lower North staff schedule found ({skipped} people of other areas)')
    st.setdefault('ftypes', {})[name] = {c: ty for c, ty in left.items() if ty} if ln else types
    st.setdefault('fmap', {})[name] = {a: b for a, b in cmap.items() if a != b}
    merge(st); st['asof'] = t; save(st)
    ch = ', '.join(f'{a}→{b}' for a, b in st['fmap'][name].items())
    print(f'dayoff: {name} -> {kept} Lower North staff ({", ".join(sorted(sched))}), {skipped} of other areas skipped'
          + (f' · codes changed to the template: {ch}' if ch else '') + (f' · codes not in the template: {", ".join(left)}' if left else ''))


def for_page(y0):
    """{'asof', 'types', 'off': {day key: {emp: code}}, 'work': {day key: {emp: code}}, 'staff': {month: {emp: shop}}, 'info': {emp: [role, name]}}
    for ln.py (day key = day number in year y0)"""
    st = load(); off, work = {}, {}
    if isinstance(st.get('sheet'), dict): merge(st)  # a state saved before "work" existed
    key = lambda y, m, d: (datetime.date(y, m, int(d)) - datetime.date(y0, 1, 1)).days + 1
    for month, rows in st.get('rows', {}).items():
        y, m = map(int, month.split('-'))
        for d, shop, emp, code in rows: off.setdefault(key(y, m, d), {})[emp] = code
    for month, emps in st.get('work', {}).items():
        y, m = map(int, month.split('-'))
        for emp, days in emps.items():
            for d, code in days.items(): work.setdefault(key(y, m, d), {})[emp] = code
    return {'asof': st.get('asof', ''), 'types': st.get('types', {}), 'off': off, 'work': work, 'staff': st.get('staff', {}), 'info': st.get('info', {})}


if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1 and sys.argv[1].lower().endswith(('.xlsx', '.xlsm')):   # local test: python pipeline/dayoff.py <schedule.xlsx>
        info = {}; t, sc = parse_file(sys.argv[1], os.path.basename(sys.argv[1]), info)
        ln = load().get('lncodes', {}); print('normalize:', {c: normalize(c, info, ln) for c in sorted({c for v in sc.values() for e in v.values() for c in e[1].values()}) if normalize(c, info, ln) != c})
        print(len(t), 'codes', t, '·', {m: len(v) for m, v in sc.items()}, 'staff')
        for m, v in sc.items(): print(m, list(v.items())[:3])
    elif len(sys.argv) > 1:   # local test: python pipeline/dayoff.py <DB_Dashboard.csv>
        t, o, s = parse(list(csv.reader(open(sys.argv[1], encoding='utf-8-sig'))))
        print(len(t), 'codes ·', {m: len(v) for m, v in s.items()}, 'staff ·', {m: len(v) for m, v in o.items()}, 'days off')
