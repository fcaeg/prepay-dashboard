"""Postpay + True Online sales from HQ's Google Form response sheets (staff log each sale in a form) -> Lower North page (/ln/).

Runs every 30 minutes at :00 / :30 Bangkok time (workflow "Form responses", .github/workflows/forms-sync.yml), independent of new Drive files:
  python pipeline/forms.py   -> reads sheet "การตอบแบบฟอร์ม 1" of both response sheets (link-shared, read with the same service account),
                               keeps the rows of the Lower North shops (perf.shops(), matched by shop code - the Area text
                               "Lower North" would also match "Lower Northeast"), stores them per month and rebuilds ln/index.html
                               when anything changed. Writes changed=true to $GITHUB_OUTPUT.
Sheets (state/ln_forms.json, edit there if HQ starts a new sheet):
  POSTPAID 101 By Shop  (การตอบกลับ)  1fFn-bTNVjoU8ctyTKNqh4NXZaf9vFd2iMjnNnVzKl0U gid 160212683
  Register True Online By Shop (การตอบกลับ) 13FqWqNdztO_2LZv_2pFyzsFS_r5PkpBmPnre-VlIbEI gid 1929383540
HQ clears the response sheet each month, so the state file of a month is replaced only by a fetch that still holds rows of that month;
earlier months stay as last seen.
Also refreshes staff days off (dayoff.update: Nami's schedule sheet -> state/ln_dayoff.json) and the War Room main battles (battle.update: Postpay / TOL area ranking tabs of the same sheets -> state/ln_battle.json).
Stored (state/ln_forms_<YYYY-MM>.csv.gz): kind P/T, ts (YYYY-MM-DD HH:MM:SS), shop, emp, channel, closed 1/0, phone, ptype, rev, reason, extra, dup
  Postpay  ptype = TYPE การนำเสนอ (Migrate / MNP / Sim Only ... ; for a lost sale the type offered), rev = column "Revenue" (package price),
           extra = ประเภทของเบอร์
  TOL      ptype = '', rev = 0, reason = สาเหตุ + อื่นๆ, extra = 'reg <วัน Register> · ติดตั้ง <วันนัดติดตั้ง>' (+ ค่ายคู่แข่ง)
  dup = 1 for a closed sale whose number was already closed earlier in the month (not counted, like HQ's "Check เบอร์ซ้ำ").
"""
import gzip, hashlib, io, json, os, sys
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); ST = os.path.join(HERE, 'state')
CFG = {'post': {'id': '1fFn-bTNVjoU8ctyTKNqh4NXZaf9vFd2iMjnNnVzKl0U', 'gid': 160212683, 'name': 'POSTPAID 101 By Shop (การตอบกลับ)'},
       'tol': {'id': '13FqWqNdztO_2LZv_2pFyzsFS_r5PkpBmPnre-VlIbEI', 'gid': 1929383540, 'name': 'Register True Online By Shop (การตอบกลับ)'}}
COLS = ['kind', 'ts', 'shop', 'emp', 'channel', 'closed', 'phone', 'ptype', 'rev', 'reason', 'extra', 'dup']

def cfg():
    fp = os.path.join(ST, 'ln_forms.json')
    if os.path.exists(fp): return json.load(open(fp, encoding='utf-8'))
    json.dump(CFG, open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1); return CFG

# ---------- fetch
def fetch_any(s, sid, gid):
    """all values of the tab with this gid (list of rows): CSV export of that tab with the service account (the sheets are link-shared).
    (The Sheets API answers 403 for this service account, so it is not used.)"""
    import csv
    r = s.get(f'https://docs.google.com/spreadsheets/d/{sid}/export', params={'format': 'csv', 'gid': gid}, timeout=120); r.raise_for_status()
    return list(csv.reader(io.StringIO(r.content.decode('utf-8-sig'))))

def fetch(s, sid, gid):
    rows = fetch_any(s, sid, gid)
    if not rows or 'ประทับเวลา' not in rows[0][0]: raise ValueError(f'unexpected sheet content: {rows[0][:3] if rows else "empty"}')
    return rows

# ---------- parse
def _ts(v):
    v = str(v).strip()
    try:
        d, t = [x.strip() for x in v.split(',', 1)] if ',' in v else v.split(' ', 1)
        dd, mm, yy = [int(x) for x in d.split('/')]; yy -= 543 if yy > 2400 else 0
        h, mi, *se = [int(x) for x in t.split(':')]
        return f'{yy:04d}-{mm:02d}-{dd:02d} {h:02d}:{mi:02d}:{(se or [0])[0]:02d}'
    except Exception: return None

def _num(v):
    try: return float(str(v).replace(',', '').strip() or 0)
    except ValueError: return 0.0

def _g(r, i): return str(r[i]).strip() if i < len(r) else ''

def parse(rows, kind, shops):
    """rows = sheet values incl. header -> DataFrame[COLS] of the given shops. Columns by position (the phone-number header is a sample number);
    'Revenue' / 'Shop Code WW' / 'Register Complete' looked up by header when present."""
    if not rows: return pd.DataFrame(columns=COLS)
    head = [str(h).strip() for h in rows[0]]
    def col(name, default):
        return head.index(name) if name in head else default
    iww, icomp, irev = col('Shop Code WW', 16), col('Register Complete', 17), col('Revenue', 18)
    out = []
    for r in rows[1:]:
        ts = _ts(_g(r, 0))
        if not ts: continue
        shop = (_g(r, iww) or _g(r, 2)).split(' ')[0].strip() or _g(r, 2).split(' ')[0]
        if shop not in shops: shop = _g(r, 2).split(' ')[0]
        if shop not in shops: continue
        res = _g(r, 5); comp = _g(r, icomp)
        closed = 1 if (comp == '1' or (comp == '' and res.startswith('ปิดการขายได้'))) else 0
        if kind == 'P':
            ptype = _g(r, 7) if closed else (_g(r, 9) or _g(r, 7))
            rev = _num(_g(r, irev)) or _num(_g(r, 12)) or _num(_g(r, 8)) if closed else 0.0
            reason = ' – '.join(x for x in (_g(r, 10), _g(r, 11)) if x) if not closed else ''
            extra = _g(r, 13)
        else:
            ptype, rev = '', 0.0
            reason = ' – '.join(x for x in (_g(r, 9), _g(r, 10)) if x) if not closed else ''
            extra = ' · '.join(x for x in ((('Register ' + _g(r, 7)) if _g(r, 7) else ''), (('ติดตั้ง ' + _g(r, 8)) if _g(r, 8) else ''),
                                            (('คู่แข่ง ' + _g(r, 13)) if _g(r, 13) else '')) if x)
        out.append([kind, ts, shop, _g(r, 3), _g(r, 4), closed, _g(r, 6).replace('-', '').replace(' ', ''), ptype, rev, reason, extra, 0])
    df = pd.DataFrame(out, columns=COLS).drop_duplicates(subset=['kind', 'ts', 'shop', 'emp', 'phone', 'closed']).sort_values('ts')
    # a number closed twice in the same month counts once (first entry)
    m = df.ts.str[:7]; key = df.kind + '|' + m + '|' + df.phone
    df['dup'] = ((df.closed == 1) & (df.phone != '') & key.where(df.closed == 1).duplicated()).astype(int)
    return df

# ---------- store
def store(df):
    """replace each month present in df; returns True when a state file changed"""
    changed = False
    for m, part in df.groupby(df.ts.str[:7]):
        fp = os.path.join(ST, f'ln_forms_{m}.csv.gz'); new = part[COLS].to_csv(index=False).encode('utf-8')
        old = gzip.open(fp).read() if os.path.exists(fp) else b''
        if hashlib.md5(old).digest() != hashlib.md5(new).digest():
            with gzip.GzipFile(fp, 'wb', mtime=0) as f: f.write(new)
            changed = True
    return changed

def main():
    sys.path.insert(0, HERE); import perf, drive_sync as ds
    shops = set(perf.shops())
    if not shops: print('forms: no shop list'); return
    s = ds.session(); c = cfg(); parts = []; raw = {}; nat = []
    import pdt; every = pdt.all_shops()
    for k, kind in (('post', 'P'), ('tol', 'T')):
        try:
            rows = fetch(s, c[k]['id'], c[k]['gid']); raw[k] = rows; d = parse(rows, kind, shops); parts.append(d)
            if every: nat.append(parse(rows, kind, every))  # all areas, for the PDT benchmarks (Nami 5 Dec 2026)
            print(f"forms: {c[k]['name']}: {len(rows) - 1} rows in sheet · Lower North {len(d)} (closed {int(d.closed.sum())}, dup {int(d.dup.sum())})")
        except Exception as e: print(f'forms: WARNING {k}:', repr(e)[:300])
    # War Room main battles (Postpay / TOL area ranking + remarks from all areas' responses), Nami 5 Dec 2026
    try:
        import battle; bchanged = battle.update(s, c, raw)
    except Exception as e: print('battle: WARNING', repr(e)[:300]); bchanged = False
    # True Online installs / Gap Install from HQ's "Pending Install TOL" file (Nami 5 Dec 2026)
    try:
        import tol_install; bchanged = tol_install.update(s, shops) or bchanged
    except Exception as e: print('tol_install: WARNING', repr(e)[:300])
    # staff days off from Nami's schedule sheet (DB_Dashboard tab), Nami 6 Dec 2026
    try:
        import dayoff; bchanged = dayoff.update(s) or bchanged
    except Exception as e: print('dayoff: WARNING', repr(e)[:300])
    if not parts: return
    df = pd.concat(parts)
    # a month is replaced as a whole, so only when BOTH sheets were read
    changed = store(df) if len(parts) == 2 else False
    if len(nat) == 2:
        try: changed = pdt.store_forms(pd.concat(nat)) or changed; print(f'forms: all areas {len(nat[0])} Postpay + {len(nat[1])} True Online rows')
        except Exception as e: print('pdt: WARNING', repr(e)[:300])
    meta_fp = os.path.join(ST, 'meta.json'); meta = json.load(open(meta_fp)) if os.path.exists(meta_fp) else {}
    if len(df) and df.ts.max()[:16] != meta.get('forms_asof'):
        meta['forms_asof'] = df.ts.max()[:16]; changed = True
    if len(parts) == 2:  # the page shows the time of the last successful pull (every 30 min, :00 / :30)
        import datetime
        meta['forms_fetched'] = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)).strftime('%Y-%m-%d %H:%M'); changed = True
    json.dump(meta, open(meta_fp, 'w'), indent=1)
    changed = changed or bchanged
    if changed:
        import ln_page; ln_page.main()
    print('forms: changed' if changed else 'forms: no change')
    fp = os.environ.get('GITHUB_OUTPUT')
    if fp: open(fp, 'a').write(f"changed={'true' if changed else 'false'}\n")

if __name__ == '__main__': main()
