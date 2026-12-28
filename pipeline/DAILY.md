# Prepay Dashboard — daily update (13:00 Bangkok)

Inputs Nami attaches each day (zip or csv):
- `daily_sales - <date>.zip`  — POS sales, month-to-date (any dates in it replace the same dates in the state)
- `stock_balance_report as of <d Mon yyyy> Time <hh.mm>.zip` — stock snapshot (replaces the previous one)
- occasionally `..._Target_of_<Mon>_26_....xlsx` (new month's targets) or `Master Prepaid.xlsx`
- occasionally `Manpower_Update_<d Mon yyyy>.xlsx` (current staff roster for No Sale analysis) →
  `python3 -I pipeline/update.py --manpower <file>` (keeps only ID, Thai name, company, role, shop, area, type, leave, DOJ), then upload `manpower.json`
- monthly `<n> Retail WW Individual Target of <Mon> <yy>_....xlsx` (sheet Indy Target) →
  `python3 -I pipeline/update.py --indtarget <file>` (PRE unit col R + PRE revenue col AJ per employee), then upload `ind_targets.json`
- occasionally a list of Serials to track (e.g. SIMs expiring next month): CSV/XLSX with a Serial column →
  `python3 -I pipeline/update.py --watch <file> --watch-label "ซิมหมดอายุ <เดือน>"` (sold status is matched on every later sales file)
- SN expiry snapshot xlsx (sheet Detail, header row 3: Material, Serial number, SLoc, อายุระบบ = expiry date, `Month/Year ที่หมดอายุ` = MM/YYYY or "New Lot"):
  Nami wants EVERY serial in the file on the page (the count must match the file). One list per expiry month "ซิมหมดอายุ <ด.ด. ปป>"
  (Thai month, BE 2-digit year) plus "ซิม New Lot". Replace pipeline/state/watch_serials.csv with the file's rows (columns serial, list,
  area '', shop_name 'SLoc <SLoc>', added, expiry = อายุระบบ as YYYY-MM-DD; Excel serial numbers converted, matcode = Material), keeping old rows only if sold;
  then run update.py with no args. Shop/area come from the stock file (shops outside the target files show "<code> (Unidentified)", Area "Unidentified"),
  sold serials from the sales state; serials in neither = "ไม่พบใน Stock" (shop shown as SLoc).
  Shops Nami says are not WW (e.g. True Shop by Partner) go in pipeline/state/watch_exclude_shops.txt and are dropped from the page.
  pipeline/state/shop_master.csv (from Nami's 'Raw Data Prepaid.xlsx', sheet Rawdata, WW-operated shops: SHOP_CODE, SHOP_NAME, CHANNEL, AREA, WW_FLAG, SHOP_STATUS):
  WW_FLAG TPNP (True Shop by Partner) is dropped automatically; WW shops outside the target files (e.g. Ten Ten Shop) get their real name / area.

- SN expiry snapshot from HQ (e.g. `Update Serial Sim with Expire date data <d Mon yyyy>.xlsx`, sheet with Status / Expire Date, or the older sheet Detail):
  `python3 -I pipeline/update.py --snexpiry <xlsx>` (Drive: names with Serial+Expire / SN sim / แจ้งเตือนซิม) - replaces the watch lists; keeps plant 0321,
  status Valid or New Lot; serials already sold stay.
- Shops added to WW outside the target files: `pipeline/state/extra_shops.csv` (shop,name,region,type,province,dm,from,note); sales count from `from`,
  no target until a target file lists the shop (then the target file's name / area win). Now: Ten Ten Shop 80101715 (BMA I - North West) and
  80101714 (UPC - West), type TenTen, under WW from 1 Nov 2026 (Nami, 5 Nov) - target pending.

## 1. Update the data and the GitHub page
```bash
cd /home/claude/prepay-dashboard            # clone https://github.com/fcaeg/prepay-dashboard if missing
git pull -q origin main
python3 -I pipeline/update.py --sales "<sales zip>" --stock "<stock zip>"   # add --target <xlsx> / --master <xlsx> when given
python3 -I pipeline/build_page.py           # writes index.html (GitHub Pages) + pipeline/out/page_doc.json
git add -A && git commit -m "Data update <date>" && git push origin main
```
`update.py` prints the headline numbers (YTD, month, latest day). Check them before publishing; it also warns
when the new month has no target file yet.

## 2. Update the Claude dashboard (https://claude.ai/artifact/VUVYJA9vZwTYyjQXvqKVYy)
For each file in `pipeline/out/` that changed — always `sales_daily.csv`, `sales_hourly.json`, `watch_serials.json`, `stock_by_shop.json`, `aging_serials.json`,
`staff.json`, `shops.json`, `matcodes.json`; `targets.json` only after a new target file —
1. upload it as an asset: Artifact `publish` with `url` = the dashboard, `file_path` = the file, `asset: true` → returns `/_blob/<id>`
2. ArtifactData `get` collection `datasets` doc `<id without extension>` for its version, then `update` it with
   `{source: {kind: "file", name: "<file name>", url: "/_blob/<id>"}, updated: {at: "<ISO time +07:00>", by: "Claude จากไฟล์ <input file name>"}}` (`if_version`).
   Do several in one ArtifactData `batch`.
3. Only if `pipeline/page.html` (or a `pipeline/*.js` it loads) changed: `update` collection `files` doc `index.html` with `file_path` = `pipeline/out/page_doc.json`, and docs `sa.js`, `promo.js`, `promo_img.js` with `pipeline/out/<name>.doc.json` (each file must stay under 256 KB). SIM cover pictures for the promo tab live in `pipeline/promo_img.js` (base64 JPEG keyed by Matcode, ~200 KB).
4. Read ArtifactData collection `data/users/me` doc `check` (up to 5 reads; none or gone = passed).
5. Delete the old blobs that are no longer referenced (Artifact `delete` with `url` + `path` = old blob id) — optional.

### Sales files saved again in Excel (28 Dec 2026)
Excel drops leading zeros / long-number digits, which changes the de-duplication key. 15-16 Dec 2026 were counted twice this way (Prepay, Vivo, Tecno);
the 2,833 + 301 + 167 extra December rows were removed on 28 Dec 2026. `pipeline/dedupe.py` now also matches bill time + shop + product + status before adding rows.

## 3. Tell Nami
One short message: data as of <latest sales time>, stock as of <stock time>, today's QTY / Net Amount, and the link
https://fcaeg.github.io/prepay-dashboard/ (GitHub Pages refreshes in 1–2 minutes).

## Automatic updates from Google Drive (GitHub Actions)
`.github/workflows/drive-sync.yml` runs every 15 minutes 09:07–22:52 Bangkok (and on demand: Actions → "Update from Google Drive" → Run workflow).
It runs `pipeline/drive_sync.py`, which lists the Drive inbox folder (`vars.DRIVE_FOLDER_ID`, read with the service account in
`secrets.GDRIVE_SA_JSON`), recognises files by name (daily_sales*, stock_balance_report*, *Target of <Mon> <yy>*, *Individual Target of*,
Manpower*, Master Prepaid*), runs update.py + build_page.py, moves the files to the sub-folder Done (or Error) and commits
`pipeline/state` + `index.html`. Processed file ids are kept in `pipeline/state/drive_done.json`.
This updates GitHub Pages only; the Claude dashboard still needs step 2 above (pull first: `git pull origin main`).

## Vivo Dashboard (https://fcaeg.github.io/prepay-dashboard/vivo/)
Same inputs as Prepay — every daily_sales / stock_balance_report run also keeps the `H/S,VIVO` rows
(`pipeline/vivo.py`, hooked into update.py; a Vivo error never stops the Prepay update):
- sales → `state/vivo_sales_<YYYY-MM>.csv.gz` (same de-dup key as SIM rows) · stock → `state/vivo_stock.csv.gz` (qty = BALANCE; names with ",DEMO" become location "<LOC> (DEMO)"; page counts MAIN_STOCK only by default)
- `VIVO Target*.xlsx` (sheet TARGET_FOR_OPERATION, brand VIVO) → `python3 -I pipeline/update.py --vivo-target <file>` (Drive: any name with "vivo" + "target")
  Since Dec 2026 the VIVO target comes from `<yyyymm>_Target by Brand ...` (same sheet, CUSTOM_BRAND = VIVO): `--mix-target` now also loads it.
  The month in the file name wins over START_DATE (Dec'26 V.1 still had START_DATE 1 Nov 2026; loaded as 2026-12 on 4 Dec 2026).
- `* PC Brand Update*.xlsx` (newest sheet "PC <MON> <yy>", column VIVO by CODE WW) → `--pc <file>` (Drive: name contains "PC Brand")
- Central-system Vivo sales (`VIVO Sale*.xlsx`, WW_FLAG = WW, sale day = YEAR/MONTH/DAY because TRANSACTION_DATE is the month end) →
  `--vivo-hist <file>` (Drive: name contains "vivo" + "sale") → `state/vivo_hist.csv.gz`. The page uses these figures up to DATA_ASOF_DATE
  and POS (TSM) daily_sales rows only for later dates (no double counting). Nami: Nov 26 portion = Oct portion until announced.
- Target to date is FLAT (Nami, 4 Nov 2026): month Target ÷ days × days passed; the 8-7-7-8 portions are no longer used (vivo_portions.json is ignored). WoW = ISO weeks Mon–Sun, latest week to date vs the same weekdays of the week before; tab 6 shows W1–W52.
- Page: `pipeline/vivo_page.html` + `out/vivo_data.json` → `vivo/index.html` (built by build_page.py). Model match: sales
  `H/S,VIVO,V80LITE,5G,6/256,...` ↔ target `VIVO V80 LITE 5G 6/256GB` (key V80LITE|5G|6256; PHOTOSET kept separate).
- Download password (Nami, 4 Nov 2026): every Excel / PNG download asks a separate password (PBKDF2 hash DL_HASH in vivo_page.html; asked once per visit).
- Password (Nami, 4 Nov 2026): the Vivo page is locked. vivo_page.py encrypts out/vivo_data.json (zlib + AES-256-GCM, key wrapped with the
  RSA public key in `pipeline/vivo_lock.json`); the browser unlocks the RSA private key with the password (PBKDF2-SHA256 250k + AES-GCM).
  The password is not stored in the repo. To change it, regenerate vivo_lock.json with the new password (new key pair) and rebuild.
  GitHub Actions needs `cryptography` (installed in drive-sync.yml).
- Tab 8 "Productivity รายสาขา" (Nami, 27 Nov 2026): page-only (no new data). Shops of type Matching / Non Matching / dtac COCO / dtac Hall
  (selector All / one type), counted if they have a Target this month or sales this / last month. Groups: 1 no sale · 2 below average ·
  3 within average (± band, default 10%, options 5 / 10 / 20%) · 4 above average. Average = MTD sales ÷ shops with sales, per shop type,
  inside the filters at the top (Region / Area / PC / Model / unit). Summary cards (click = filter the list) + table by type + shop list; Excel export.
- Tab 9 "Focus Model" (Nami, 27 Nov 2026): page-only. Own model picker (default = Y05, all capacities; the viewer's choice is saved in the browser; empty = all models; the top Model filter is not used),
  rows by Model / Area / shop, columns = days 1..Day-1 of the month; two tables: QTY and Net Amount (always Net, not the unit button); Excel export.
- Tab 10 "Ranking รุ่น" (Nami, 6 Dec 2026; template = an OPPO Reno16 board, styled in vivo navy): page-only. Own model picker (default = the family with
  the largest Net target this month, e.g. V80) + own QTY / Net toggle. KPI cards (latest day vs Target/day, MTD, month Target, RR, GAP + needed per day, Stock +
  shops with Target but 0 stock), Region table, Area ranking sorted by RR %Achieve (RR = Sale ÷ days passed × days in month). Sale columns per model when
  <= 4 models picked, else per family when <= 4 families. Excel export.
- Header summary buttons (Nami, 19 Dec 2026), small and faded at the top right, both behind the download password: "L" = LINE text like the Prepay
  Dashboard's (today vs flat daily Target, MTD vs Target to date, Gap, Region, Top / Bottom 3 Areas today and MTD); "⬇ สรุปรายวัน" = PNG (vivo navy) with
  KPI cards, Region table and the 15 Areas ranked by today's %Ach (Target/day = month Target ÷ days in month; Target to date = Target/day × days passed).
  Both follow the filters and unit at the top. `daySum()` / `daySumText()` / `daySumPNG()` in vivo_page.html.
- PNG buttons on tabs 2 / 9 / 10 (Nami, 6 Dec 2026): `tabPNG()` draws title + KPI cards + the tab's Excel sheets on a canvas (tab 10 in vivo navy, heat colours, rank medals); behind the download password like Excel.

## GIA Dashboard (https://fcaeg.github.io/prepay-dashboard/gia/)
Gadget / IOT / Accessory sales of Nami's North shops, same daily_sales input (`pipeline/gia.py`, hooked into update.py; a GIA error never stops Prepay).
- GIA rule: ACC → Accessory · WATCH / OTT / IT → Gadget · IOT, T,IOT → IOT · lines with a `FOC` part are not counted; H/S, SIM, IPAD, scratch cards are not GIA
  (checked against Nami's GIA_North_Nov_1.xlsx: 27/28 shops identical, the 28th had a sale after her file's time).
- A daily_sales file is a snapshot: for its main days (>= 100 rows of that bill date) the newer file REPLACES that day (cancelled bills drop out);
  `meta.json gia_day_asof` keeps the latest bill time per day, an older snapshot never overwrites a newer one. → `state/gia_sales_<YYYY-MM>.csv.gz`
- Shops, sections, order and month targets come from Nami's report `GIA_North_<Mon>_<d>.xlsx` (sheets UN / LN) →
  `python3 -I pipeline/update.py --gia-target <file>` (Drive: any xlsx whose name starts with "GIA") → `state/gia_targets.csv`; the file is kept as
  `state/gia_template.xlsx` and every build writes `gia/xlsx/GIA_North_<Mon>_<d>.xlsx` for each day of the month (template filled with values, no external links).
- Target per day = month target ÷ days in month (template: ÷30). Page: `pipeline/gia_page.html` → `gia/index.html` (gia_page.py, built by build_page.py).
- Nov 2026: no daily_sales file for 3 Nov in Drive; 2 Nov is up to 21:45, 4 Nov up to 16:23 (partial).

### Instant start from Drive (Google Apps Script)
`pipeline/drive_trigger.gs` runs every minute in Nami's Google account (script.google.com): when a data file appears in the
inbox folder it calls the GitHub workflow_dispatch API, so the update starts within ~1 minute instead of waiting for GitHub's
(often late) schedule. Script Properties: FOLDER_ID, GITHUB_TOKEN (fine-grained, fcaeg/prepay-dashboard, Actions read/write).

### Stock folder
Stock files may be dropped in the "Stock" folder next to the inbox ("POS Sale Report (TSM)"). The Apps Script (drive_trigger.gs,
copyNewStock) copies each new stock_balance_report file into the inbox (original stays in Stock); files older than 3 days are skipped.
Stock time = the date/time in the file name ("... 7 Nov 2026 Time 1100.zip" -> 2026-11-07 11:00), else the file's upload time.

### Rebuilding pages by hand
pipeline/out/ is gitignored, so a local copy can be stale. Always run `python3 -I pipeline/update.py` (no args) before
`build_page.py`, or the Prepay page is rebuilt from old data (happened 7 Nov 2026: stock went back to 5 Nov).

### Gross unit (Vivo)
Gross = QTY x RRP per model. RRP file: an xlsx with columns Model | RRP and "vivo" + "RRP" in its name (Drive or `update.py --vivo-rrp`);
rows are kept in state/vivo_rrp.csv and matched to models at build time (model + memory, optional 4G/5G, "Set" = PHOTOSET; a row
without memory covers all sizes without their own row). Gross target = QTY target x RRP. Models without RRP: sales use the
actual full price (PRICE x QTY / AMOUNT), targets use the Net target. The Amount column (7 Nov) is switched off (SHOWA = false).

### Page size
`pipeline/page.html` must stay under ~250 KB as a Claude files doc; the ranking/tables/stock/watch script now lives in `pipeline/pc_main.js`
(loaded with <script src>, inlined for GitHub, published as files doc `pc_main.js`). Put new code in sa.js / pc_main.js, not page.html.
### Stock history / out-of-stock card
Each stock file appends shop x matcode counts to state/stock_hist.csv.gz (180 days); out/stock_lastpos.json = last stock file in which a
shop still had a Matcode it has 0 of now. Card "สินค้าหมด ราย Matcode" (Stock tab): out since ≈ later of last sale / last stock seen,
avg = units in the 28 days before that ÷ 28, lost = avg × days out × list price; Excel via SheetJS (cdnjs) on click.

## Shop Performance Dashboard (https://fcaeg.github.io/prepay-dashboard/performance/)
Upper North shop performance (radar summary → detail per topic). `pipeline/perf.py` (hooked into update.py; an error never stops Prepay),
page `pipeline/perf_page.html` → `performance/index.html` (perf_page.py, built by build_page.py). Data stays inline (no fetch).
- Shops (Nami, 13 Nov 2026): region UPC - Upper North of the target file, minus type Lotus's (Nan, Hangdong, Chiang Khong) = 17 shops.
- Targets: the same Drive files as Prepay — `*Target of <Mon> <yy>*` → `state/perf_targets.csv` (POST / TOL / DEVICE / ACC=GIA / TVS:
  Target Subscribers + Target Revenue), `*Individual Target of*` → `state/perf_ind_targets.csv` (same products per employee).
- Actuals: Device = H/S (incl. tablets) + IPAD, no FOC (Nami, 13 Nov 2026) from every daily_sales → `state/perf_dev_<YYYY-MM>.csv.gz`
  (day x shop x SALE_CODE; newer snapshot of a day replaces it). GIA from gia.py's state. SALE_CODE = emp_id8 of the Indy Target.
- % = actual ÷ (month target × days to latest sale ÷ days in month); previous month = full month.
- Pending: Postpay / TOL / TVS actuals (report from Nami), Service & Retention, EBIT & Revenue, Sale Longevity; Oct 2026 actuals.
- Nov 2026 Device was backfilled by hand from Drive snapshots: 3 Nov missing, 4 Nov up to 16:23, 5 Nov up to 19:00 (Device understated).
- Postpay (13 Nov 2026): `3.Self Refresh Postpaid Rawdata This year <yyyy> For DB.zip` (xlsx ~140 MB, sheet Rawdata, whole year, DATA_ASOF_DATE)
  → `update.py --postpay <xlsx>` (Drive: name contains "postpaid" + "raw") → `state/perf_post.csv` (17 shops, month x day x shop x activity x SIM_STATUS).
  QTY vs target POST subscribers, NET_AMOUNT vs target POST_NEW revenue (≈ 600-650 THB/sub, matches the file's net RC). No salesperson column,
  so Staff Productivity has no Postpay. Each product's "target to date" uses that product's latest data day (frac_p).
- True Online / True Visions (14 Nov 2026): `3.Self Refresh TrueOnline Rawdata ...` / `3.Self Refresh TrueVision Rawdata ...` (same Rawdata layout)
  → `--tol-raw` / `--tvs-raw` (Drive: "trueonline"/"truevision" + "raw") → `state/perf_tol.csv` / `perf_tvs.csv`. Net Amount vs TOL_NEW / TVS_NEW
  (all three Rawdata files are new sales; Nami confirmed POST_NEW on 14 Nov). Postpay lines with SIM_STATUS Suspend / Terminate are not counted.
- `Inspect Drive file` workflow (manual, `pipeline/inspect_drive.py`): prints a Drive file's column structure only — use it before wiring a new report.
- All Product (14 Nov 2026): `Self Refresh All Product Rawdata Latest 2 Months For DB.zip` (sheets DEVICE, GIA, POSTPAID, PREPAID, TRUEONLINE,
  TRUEVISION; every line has SALE_ID) → `--allprod` (Drive: "all product" + "raw") → `state/perf_allprod.csv` (PREPAID skipped).
  Used for staff-level Postpay / TOL / TVS (SALE_ID = emp_id8), and for Device / GIA of a month with no TSM daily_sales (Oct 2026).
  Shop-level Postpay / TOL / TVS still come from the yearly Rawdata files.
- TVS open question (14 Nov): the TrueVision Rawdata / TRUEVISION sheet hold TVS NOW only (~220/month for the 17 shops vs target ~1,400).
- TVS (Nami, 14 Nov 2026: count bundles): TVS = TVS NOW lines except "REDEEM ... POSTPAID / TOL" (bundle entitlement) + Postpay lines whose
  PRICE_PLAN_TYPE has "TVS" (5G DEVICE TVS) + TOL lines whose CAMPIGN_CODE starts 3P / 4P (3POTT, 4POTT). Net of a bundled unit =
  QTY x (TVS_NEW ÷ TVS subs of the month's target). Flags are set when the Rawdata / All Product files are read (column `flag`).
- Reprocess a file already in Done: Actions → "Update from Google Drive" → Run workflow → reprocess = name prefixes separated by |.
- EBIT & Revenue (Nami, 14 Nov 2026): `<n>. <yyyy>_Performance Report (Model WW)_<Mon>'<yy> ....xlsb` (monthly, ~3 months behind; sheet
  "Data Model 2 WW" = P&L per shop per month; column positions are checked by name in perf.PL_FIELDS) → `--pl` (Drive: "performance report")
  → `state/perf_pl_shop.csv` (our shops) + `perf_pl_bench.csv` (month x BMA/UPC x type sums). Radar = 6 values PER SQM (SQM All):
  Revenue, GM, EBIT, Front Cost (inverse), rent ค่าเช่า (inverse) per sqm + GM per staff (column Man; replaced Transactions/sqm, Nami 14 Nov);
  100 = UPC average of the same shop type
  (area: mix-weighted by our shops' sqm). BMA shown for reference. DTAC COCO / HALL have no SQM in the report → no per-sqm values.
  GitHub Actions installs pyxlsb for .xlsb. First load (Aug 2026 report) was done by hand from the file Nami attached in chat.
- DTAC COCO (D) shops 80101655 / 80101661 / 80101670 = 10 sqm each (Nami, 14 Nov 2026; perf.PL_SQM_OVERRIDE), compared with UPC Non Matching.
- Service & Retention (Nami, 14 Nov 2026): `Retention_Shops_<yyyy-mm-dd> <Postpay|True Online|True Visions>.csv` (all shops, month to date:
  Req / Save / Cancel / %Save / Rev Req / Rev Save) → `--retention <csv> ...` (Drive: names starting "Retention_Shops") → `state/perf_ret.csv`
  (month from the date in the name; a newer file of the same month + product replaces it). KPI = %Save (Save ÷ Req), pass mark 88%.
  Radar plots %Save ÷ 88% but labels the real %Save; no previous-month line (Nami, 14 Nov 2026). BMA = Region starting "BMA", the rest UPC. Service Level / iCsat / On Time: pending.
- Service Level / iCsat / On Time (Nami, 14 Nov 2026; pass 85% / 92% / 95%): `ServiceLevel_Shops_<date>.csv` (Shop Code, Transactions,
  SL% Overall), `OnTime_by_Shop_<date>.csv` and `iCSAT_by_Shop_<date>.csv` (no code column: the 8-digit code is read from the end of
  the Shop name) → `--service <csv> ...` (Drive: names starting ServiceLevel / OnTime / iCSAT; a zip may hold all three) → `state/perf_svc.csv`
  (num/den per shop: SL = SL% x Transactions, On Time = in due ÷ (in due + closed over due + pending over due), iCsat = % x surveys).
  drive_sync unpacks every csv of a retention / service zip.
- Sale Longevity (Nami, 14 Nov 2026): `True_Mobile_Care_Shops_<date>.csv` (Target / Actual units) and `Extended_W_Shops_<date>.csv`
  (Target ฿ / Actual ฿) vs target to date; `Trade_In_Shops_<date>.csv` (trade-in ÷ handset) and `Downsell_SharePlan_by_shop.csv`
  (Down Sell ÷ RC Prev, lower is better; no date in the name → the day before the run) vs the UPC average (Nami: "use the average").
  Customer Hub = `consent_shop_performance_<from>_<to>.csv` (CONSENT_ACQUISITION vs TARGET_CONSENT to the <to> date; Nami 14 Nov).
  → `--longevity <csv> ...` → `state/perf_lon.csv`. No previous-month line.
- Per-axis analysis (Nami, 14 Nov 2026): every detail page has a "วิเคราะห์รายแกน" card (chips per axis → ✅ strengths / ⚠️ alerts + table).
  Sale / Staff use `state/perf_dims.csv` (built by merge_allprod from the All Product file: per product × month × scope (our shop codes,
  UN, UPC, BMA; WW shops only; no Suspend/Terminate) × dimension (ACTIVITY_GROUP, GP_SKU, CAMPAIGN_GROUP_LV1, NET_RC_TIER, BRAND,
  CAMPIGN_CODE, RC_TIER, FLAG_BUNDLE, TECHNOLOGY, SUB_PRODUCT, CATEGORY, SUB_CATEGORY, PRICE_TIER, CAPACITY; TVS 'ที่มา' = sources)).
  Rules: mix share ±4 pp vs UPC, units per shop vs UPC <70 / ≥130 (area view only), net per unit <85% of UPC, daily run-rate <70% of last month;
  NOT_CLASSIFIED / blank values stay in the tables only. EBIT uses P&L lines per sqm (area_lines / shops[].lines) vs UPC.

## Device by Brand / GIA radars (14 Nov 2026)
- Targets: `<yyyymm>_Target by Brand ...xlsx` → perf_brand_target.csv · `<yyyymm>_Target GIA by CATEGORY ...xlsx` → perf_gia_target.csv (drop into the Drive inbox, as-is or zipped).
- Actual: All Product Rawdata (perf_dims.csv) — Device by BRAND, GIA by BRAND (Apple, Samsung, Suplife PVL + top-3 other brands); Target to date = month target × All Product as-of day ÷ days in month.
- Axes = top 8 by current-month Net target, rest grouped as "อื่นๆ". Built by perf._mix_build → `mix` in perf_data.json; page views detailMix / mixAnalysis.

## Staff drill-down (14 Nov 2026)
- All Product dims now also carry scope `E:<SALE_ID>` (our shops), dim `เบอร์มงคล` (Postpay: CAMPAIGN_GROUP_LV1 = เบอร์มงคล → "มงคล · <LV2>", else เบอร์ทั่วไป) and dim `สินค้า` = "SUB_MODEL|BRAND|CATEGORY / SUB_CATEGORY" (Device / GIA, local scopes). Staff / item detail is shipped for the current month only.
- Page: Staff product chips + "ดูเพิ่มเติม" modal (showStaff); Staff Ranking table on Device by Brand / GIA pages (mixStaffTable).

## เบอร์มงคล Indi (14 Nov 2026)
- File `Mongkol_Indi_Staff_MONGKOL_QTY_<yyyymm>.csv` (csv or zip) → perf.merge_mongkol → state/perf_mongkol.csv (all WW staff, no names). Drive kind `mongkol`, update.py `--mongkol`.
- Shop = sum of its staff (bottom-up); target to date = target × (ACTUAL ÷ ACTUAL-RR of the file). This file is the main lucky-number figure on the page (Sale card, Staff table, drill-down); the All Product campaign split stays as a breakdown only.

## Stock + Prepay on the Performance page (14 Nov 2026)
- Stock: update.merge_stock → perf.set_stock (same stock_balance_report as the Prepay Dashboard, every update) → state/perf_stock.csv (our shops, Device / GIA, qty by location). Labels from perf_items.csv (PRODUCT_CODE → model / brand / category, written by merge_allprod). Shown in the best-seller panels (stock พร้อมขาย = MAIN_STOCK without DEMO, days cover).
- Prepay is the 6th Sale / Staff axis: target targets_all.csv (PRE), individual ind_targets.csv (pu / pn), actual sim_<month>.csv.gz (Payment +1 / CreditNote -1) - all from the Prepay Dashboard state, so it updates with every sales / target file.

## Lower North Sale Monitoring (https://fcaeg.github.io/prepay-dashboard/ln/) — Nami, 2 Dec 2026
- `pipeline/ln_monitor.html` + `out/ln_data.json` (keys y0, ds, ss, tgm, itg, tl, split) → `ln/index.html`; LINE summary / One Page / Tracking are header buttons on the same page (code from the retired v1 page, on key `m1`); `ln/v1/` now redirects to `ln/`. War Room tab reads `state/ln_warroom.json` (from a Drive file named *War Room*.xlsx → `update.py --ln-warroom`). Built by `ln_page.py`.
- Tabs: ภาพรวม (Today default / WOW / MTD / YTD; Today = timeline per shop, other periods = %ACH heatmap), รายสาขา, รายพนักงาน (+ Productivity Per Staff). Product order Postpay, Device, GIA, True Online, Prepay; shop groups Matching Shop, Dtac Hall, Non Matching, Coco; %ACH 2 decimals.
- Daily target: 8779 (8-7-7-rest days; 30-day month = 8778) with per-product bucket shares from `state/ln_split.json`, or Flat Rate. Shares come from Nami's `Summary_877X <Mon>.xlsx` (sheet per product, AVG column): Drive name containing 877X, or `python3 -I pipeline/update.py --ln-split <xlsx>`.
- Normal = fixed daily target. Rollover = (month target − actual before the first day of the period) spread over the remaining days by the same weights.
- YTD history: Device perf_dev / perf_allprod (Jul on), GIA gia_sales, Prepay sim, Postpay / True Online = forms (Dec 2026 on) else perf_post / perf_tol. %ACH counts only days whose month has a target.
- Stock tab (Nami, 2 Dec 2026): every stock_balance_report also goes to `ln.add_stock` → `state/ln_stock_hist.csv.gz` (asof, shop, code, name, prod D/G/R, qty; MAIN_STOCK, no DEMO, Lower North shops, 120 days). Backfilled from the Drive stock files of 10 Nov – 1 Dec 2026.
  Cover Week = stock ÷ (sales of the last 28 days ÷ 4); 4 weeks = enough. Out of stock since = later of the last sale and the last stock file that still had the item (recall / transfer case). Lost sales = units per day over the 28 days before that date × days out (max 28) × average price.

## Extra targets: Apple Sheep / Extended Service / Mobile Care / Retention Churn Cap (Nami, 5 Dec 2026)
- HQ files `<n> Retail WW Apple Sheep Target <Mon> <yy>_...`, `... Target Extended Service of ...`, `... Target Mobile Care of ...`, `... Retention Churn Cap of ...`
  (zip or xlsx) → Drive kind `xtarget` → `update.py --xtarget <files>` → `pipeline/xtarget.py` → `state/x_targets.csv`
  [month, prod AS/EXT/TMC/CHURN/DSELL, level shop|emp, shop, emp, sub, q, n, ver]. A newer file of the same product + month replaces it (V.1 → V.2 ...).
- Sheets: Apple Sheep TARGET_BOTTOMUP (shop x CASE/OTHERS: Target QTY / Target NET AMOUNT) + Individual Target (APPLE SHEEP QTY / REV);
  Extended / Mobile Care Target by Store (SHOP_WW, QTY, NET_AMOUNT; Mobile Care has no amount) + Individual Target (QTY / NET_AMOUNT);
  Churn Cap: Shop Target (Churn Value) / (Downsell) cols 9-11 = TMH/TOL/TVS, Indy Target (header row 4) cols 12-14 Downsell, 15-17 Churn Value
  (block order read from the label rows; Dec'26 V.2 sums checked: LN Churn TMH 670,348 · Downsell TMH 1,320,337).
- Page: Lower North tab "Target เพิ่มเติม" (ln.py `_xtargets` → DATA.xt): cards, shop table, staff table (search). Actual only for Mobile Care (units)
  and Extended (baht) from the latest True_Mobile_Care_Shops / Extended_W_Shops KPI file of the same month (perf_lon). Apple Sheep / Churn actuals: pending.
- Shop Performance page (Nami, 5 Dec 2026): perf.`_xt_build` → D.xt. Sale Longevity: TMC / Ext. Warranty targets replaced by the HQ files when they
  cover the KPI files' month (`tsrc`); new axis Apple Sheep (actual = gia_sales lines ACC + brand APPLE, no FOC, shop + SALE_CODE; vs HQ target to date)
  + card "เป้ารายพนักงาน". Service & Retention: new axis Churn Cap, LOWER IS BETTER (Nami): actual = Rev Req − Rev Save of Retention_Shops
  (Postpay = TMH, True Online = TOL, True Visions = TVS) vs cap × days passed; index = cap to date ÷ actual (max 150); shown only when the Retention
  month = the cap month. Assumptions to confirm with Nami: Apple Sheep = Apple-brand ACC lines; churn value = Rev Req − Rev Save.

## บริการเสริมจากบอท LINE aeg work (Nami, 10 Dec 2026)
- Branches text in a LINE group, silent bot (Apps Script bound to Google Sheet `LINE_Sales_Bot`):
  `#ยอด 14.00 True Shop Central Phitsanulok` then one line per staff `<emp id> <name>: SG 1, TI 1, MC 2` (`-` = no sales).
  Items: loans PN (Paynext Extra) / SF+ / SG / UF (U-fund) / SL (S-Leasing), TI (Trade in), MC (Mobile Care), EW (Extended W.).
  Every round is the cumulative day total; rounds 14.00 / 17.00 / สิ้นวัน (no round typed: before 15:00 / before 19:00 / later).
  Sheet `Reports` = one row per date x round x emp id (resend replaces); `Issues` = unreadable lines / ids not in the roster.
- Roster: `ln_page.roster()` writes `ln/roster.json` (shops + staff from DATA.mp / names / mps tags); the bot fetches it (cached 6 h).
- Bot pushes alerts to Nami only (15:00 / 18:00 / 22:00 via a 10-minute `tick` trigger); never replies in the group.
- Views: `salesbot/lb.js` (LBV.mount / LBV.cards) reads `<web app>/exec?action=data&from&to` live, used by `salesbot/index.html`,
  `ln_monitor.html` tab `lb` and `ln_summary.html` (overview cards `#lbOvCards` + tab `lb`). API URL = `API` in lb.js.
- Self-reported counts; HQ Trade_In / loan / Mobile Care / Extended files stay the official numbers in Analysis / Target tabs.
