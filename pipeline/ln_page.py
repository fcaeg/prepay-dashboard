"""Builds the Lower North pages from out/ln_data.json:
  ln/index.html    = Lower North Sale Monitoring (pipeline/ln_monitor.html, Nami 2 Dec 2026)
  ln/v1/index.html = redirect to ln/ (the earlier page's LINE summary, One Page and Tracking are buttons on the new page)"""
import datetime, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

def main():
    sys.path.insert(0, HERE); import ln; ln.build()  # always rebuild from pipeline/state (out/ is not in git)
    fp = os.path.join(HERE, 'out', 'ln_data.json')
    if not os.path.exists(fp): print('ln page: no data'); return
    full = json.load(open(fp, encoding='utf-8'))
    new_keys = ('y0', 'ds', 'ss', 'tgm', 'itg', 'tl', 'split', 'psrc', 'stk', 'fc', 'war', 'm1', 'mp', 'mp_asof', 'mp_hide', 'xt', 'battle', 'tins', 'pdt', 'ptg', 'dayoff')
    common = {k: full[k] for k in ('asof', 'forms_asof', 'forms_fetched', 'names', 'shops') if k in full}
    pages = [('ln_monitor.html', 'ln', {**common, **{k: full[k] for k in new_keys}})]
    now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
    for tpl, d, data in pages:
        js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        html = open(os.path.join(HERE, tpl), encoding='utf-8').read().replace('__DATA__', js, 1) \
            .replace('__BUILT__', f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.', 1)
        os.makedirs(os.path.join(ROOT, d), exist_ok=True); out = os.path.join(ROOT, d, 'index.html')
        open(out, 'w', encoding='utf-8').write(html); print(out, os.path.getsize(out))
    # Reconcile page (ln/recon/): Self Refresh Device / Prepaid (HQ) vs the dashboards' TSM numbers (Nami 5 Dec 2026)
    try:
        import selfrefresh; selfrefresh.build()
        rp = os.path.join(HERE, 'out', 'recon_data.json')
        if os.path.exists(rp):
            js = open(rp, encoding='utf-8').read().replace('</', '<\\/')
            html = open(os.path.join(HERE, 'ln_recon.html'), encoding='utf-8').read().replace('__DATA__', js, 1) \
                .replace('__BUILT__', f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.', 1)
            d = os.path.join(ROOT, 'ln', 'recon'); os.makedirs(d, exist_ok=True)
            open(os.path.join(d, 'index.html'), 'w', encoding='utf-8').write(html)
            import shutil; shutil.copy(os.path.join(HERE, 'out', 'recon_detail.json'), os.path.join(d, 'detail.json'))
            print(os.path.join(d, 'index.html'), os.path.getsize(os.path.join(d, 'index.html')))
    except Exception as e: print('recon page: WARNING', repr(e))
    # the earlier page (ln/v1/) is retired: its LINE summary / One Page / Tracking are buttons on the new page (Nami 2 Dec 2026)
    v1 = os.path.join(ROOT, 'ln', 'v1'); os.makedirs(v1, exist_ok=True)
    open(os.path.join(v1, 'index.html'), 'w', encoding='utf-8').write('<!doctype html><meta charset="utf-8"><title>Lower North Sale Monitoring</title>'
        '<meta http-equiv="refresh" content="0; url=../"><a href="../">Lower North Sale Monitoring</a>')

if __name__ == '__main__': main()
