"""One-off (workflow "LN backfill", runs by itself when this file changes on main): read every daily_sales file already in the
Drive inbox / Done folder created on or after FROM (default 2026-11-01), keep the Lower North Device lines with their model
(ln.add_sales), then rebuild ln/index.html. Files are read oldest first; a newer snapshot of a day replaces the older one."""
import os, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drive_sync as ds, update, ln, ln_page

def main():
    s = ds.session(); folder = os.environ['DRIVE_FOLDER_ID'].strip(); frm = os.environ.get('FROM') or '2026-11-01'
    files = ds.ls(s, folder) + ds.ls(s, ds.subfolder(s, folder, 'Done'))
    sales = sorted([f for f in files if ds.kind(f['name']) == 'sales' and f['createdTime'] >= frm], key=lambda f: f['createdTime'])
    tmp = tempfile.mkdtemp(); print(f'{len(sales)} sales files since {frm}')
    for f in sales:
        try: raw, _ = update.read_csv_any(ds.download(s, f, os.path.join(tmp, f['id']))); print(f['createdTime'][:16], f['name'], end=' · '); ln.add_sales(raw)
        except Exception as e: print('  skipped', f['name'], e)
    ln_page.main()

if __name__ == '__main__': main()
