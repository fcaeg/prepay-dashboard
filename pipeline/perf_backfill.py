"""One-off rebuild of the Performance page's Device sales (perf_dev_<month>.csv.gz) after the region changed:
every daily_sales file in Drive Done created since SINCE (env, default 2026-11-01) is read again, oldest first,
and only perf.add_sales runs on it (the Prepay / GIA / Vivo / Tecno data are not touched)."""
import os, sys, glob, json, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import drive_sync as ds, update, perf
since = os.environ.get('SINCE', '2026-11-01')
for f in glob.glob(os.path.join(perf.ST, 'perf_dev_*.csv.gz')): os.remove(f)
m = perf._meta(); m['perf_day_asof'] = {}; m['perf_sales_asof'] = ''; json.dump(m, open(perf._p('meta.json'), 'w'), indent=1)
s = ds.session(); done = ds.subfolder(s, os.environ['DRIVE_FOLDER_ID'].strip(), 'Done')
files = sorted([f for f in ds.ls(s, done) if f['name'].lower().startswith('daily_sales') and f['createdTime'] >= since], key=lambda f: f['createdTime'])
print(f'backfill: {len(files)} daily_sales files since {since}')
tmp = tempfile.mkdtemp()
for i, f in enumerate(files):
    fp = ds.download(s, f, os.path.join(tmp, str(i)))
    raw, _ = update.read_csv_any(fp); print(i + 1, f['name'], f['createdTime'][:16], end=' · '); perf.add_sales(raw)
    os.remove(fp)
