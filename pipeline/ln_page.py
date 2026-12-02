"""Builds the Lower North pages from out/ln_data.json:
  ln/index.html    = Lower North Sale Monitoring (pipeline/ln_monitor.html, Nami 2 Dec 2026)
  ln/v1/index.html = the earlier page (pipeline/ln_page.html: LINE summary, One Page, Tracking)"""
import datetime, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

def main():
    sys.path.insert(0, HERE); import ln; ln.build()  # always rebuild from pipeline/state (out/ is not in git)
    fp = os.path.join(HERE, 'out', 'ln_data.json')
    if not os.path.exists(fp): print('ln page: no data'); return
    full = json.load(open(fp, encoding='utf-8'))
    new_keys = ('y0', 'ds', 'ss', 'tgm', 'itg', 'tl', 'split', 'psrc', 'stk', 'fc')
    common = {k: full[k] for k in ('asof', 'forms_asof', 'forms_fetched', 'names', 'shops') if k in full}
    pages = [('ln_monitor.html', 'ln', {**common, **{k: full[k] for k in new_keys}}),
             ('ln_page.html', os.path.join('ln', 'v1'), {**common, 'months': full['months']})]
    now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=7)
    for tpl, d, data in pages:
        js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
        html = open(os.path.join(HERE, tpl), encoding='utf-8').read().replace('__DATA__', js, 1) \
            .replace('__BUILT__', f'{now.day} {TH[now.month - 1]} {now.year + 543} {now:%H:%M} น.', 1)
        os.makedirs(os.path.join(ROOT, d), exist_ok=True); out = os.path.join(ROOT, d, 'index.html')
        open(out, 'w', encoding='utf-8').write(html); print(out, os.path.getsize(out))

if __name__ == '__main__': main()
