/* ---------- Sale Analysis ---------- */
const SA = (() => {
  const D = 864e5, iso = (x) => x.toISOString().slice(0, 10), add = (ds, n) => iso(new Date(Date.parse(ds + 'T00:00:00Z') + n * D)), diff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / D);
  const isoW = (ds) => { const d = new Date(ds + 'T00:00:00Z'); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3); const y = d.getUTCFullYear(); const f = new Date(Date.UTC(y, 0, 4)); return { y, w: 1 + Math.round(((d - f) / D - 3 + ((f.getUTCDay() + 6) % 7)) / 7) }; };
  const wRange = (y, w) => { const f = new Date(Date.UTC(y, 0, 4)); const mon = new Date(f.getTime() - ((f.getUTCDay() + 6) % 7) * D + (w - 1) * 7 * D); return [iso(mon), iso(new Date(mon.getTime() + 6 * D))]; };
  const LV = { zone: 'Region', area: 'Area', shop: 'สาขา', emp: 'พนักงาน', group: 'กลุ่มประเภทซิม', sub: 'ประเภทซิม (รุ่นย่อย)', mat: 'ชนิดซิม (Matcode)' };
  const info = () => { const pr = dash.params(); return period(pr.saperiod || 'mtd', pr.saweek); };
  const period = (pd0, wk0) => { const r = PC.rows('enriched'); if (!r || !r.length) return null; const today = r.reduce((a, x) => (x.date > a ? x.date : a), ''); const cur = isoW(today);
    const pr = dash.params(); const pd = pd0 || 'mtd'; const wk = Math.min(+(wk0 || cur.w), cur.w); let from, to = today, pf = null, pt = null, label, plabel, cs, ps;
    if (pd === 'today') { from = today; pf = pt = add(today, -7); label = 'Today ' + PC.day(today); plabel = 'Same Day LW = วันเดียวกันของสัปดาห์ก่อน (' + PC.day(pf) + ')'; cs = 'Today'; ps = 'Same Day LW'; }
    else if (pd === 'week') { const [a, b] = wRange(cur.y, wk); from = a; to = b < today ? b : today; pf = add(a, -7); pt = add(to, -7); label = 'Week ' + wk; plabel = 'W' + (wk - 1) + ' = สัปดาห์ก่อน ช่วงวันเดียวกัน'; cs = 'W' + wk; ps = 'W' + (wk - 1); }
    else if (pd === 'ytd') { from = today.slice(0, 4) + '-01-01'; label = 'YTD ' + (+today.slice(0, 4) + 543); plabel = null; cs = 'YTD'; ps = null; }
    else { from = today.slice(0, 8) + '01'; const y = +today.slice(0, 4), m = +today.slice(5, 7); const pm = m === 1 ? (y - 1) + '-12' : y + '-' + String(m - 1).padStart(2, '0'); const pdays = new Date(Date.UTC(+pm.slice(0, 4), +pm.slice(5, 7), 0)).getUTCDate();
      pf = pm + '-01'; pt = pm + '-' + String(Math.min(+today.slice(8, 10), pdays)).padStart(2, '0'); label = 'MTD ' + PC.mon(today.slice(0, 7)); plabel = 'LMTD = เดือนก่อน ช่วงวันเดียวกัน (' + PC.day(pf) + ' – ' + PC.day(pt) + ')'; cs = 'MTD'; ps = 'LMTD'; }
    return { today, cur, pd, wk, from, to, pf, pt, label, plabel, cs, ps, lvl: pr.salevel || 'zone' }; };
  const base = () => { const r = PC.rows('enriched'), I = info(); if (!r || !I) return null; const p = PC.P();
    return r.filter((x) => PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype) && (p.group === 'ALL' || x.group === p.group) && ((x.date >= I.from && x.date <= I.to) || (I.pf && x.date >= I.pf && x.date <= I.pt))); };
  const simList = () => { const r = base(), I = info(); if (!r) return []; const N = PC.isNet(); const m = new Map(); for (const x of r) if (x.date >= I.from && x.date <= I.to) m.set(x.group, (m.get(x.group) || 0) + (N ? x.net : x.units)); return [...m.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]); };
  const sim = () => { if (PC.P().group !== 'ALL') return PC.P().group; if ((dash.params().salevel || 'zone') === 'group') return 'ALL'; const v = dash.params().sasim; const l = simList(); return l.includes(v) ? v : 'ALL'; };
  const subList = () => { const r = base(), I = info(); if (!r) return []; const s = sim(); const N = PC.isNet(); const m = new Map(); for (const x of r) if (x.date >= I.from && x.date <= I.to && (s === 'ALL' || x.group === s)) m.set(x.simtype, (m.get(x.simtype) || 0) + (N ? x.net : x.units)); return [...m.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]); };
  const subSel = () => { if ((dash.params().salevel || 'zone') !== 'mat') return 'ALL'; const v = dash.params().sasub; return subList().includes(v) ? v : 'ALL'; };
  const memo = new Map();
  const aggBy = (LVL) => { const I = info(), r = base(); if (!I || !r) return null; const s = sim(); const k = JSON.stringify([LVL, I, s, subSel(), PC.P(), PC.M(), (PC.rows('enriched') || []).length]); if (memo.has(k)) return memo.get(k); const sb = subSel(); if (memo.size > 40) memo.clear();
    const staff = new Map((PC.rows('staff') || []).map((x) => [String(x.emp), x])), shops = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
    const lvl = LVL === 'group' && s !== 'ALL' ? 'sub' : LVL; const mats = new Map((PC.rows('matcodes') || []).map((x) => [String(x.matcode), x]));
    const key = (x) => (lvl === 'zone' ? PCzone(x.area) || '-' : lvl === 'area' ? x.area : lvl === 'shop' ? String(x.shop) : lvl === 'emp' ? String(x.emp) : lvl === 'sub' ? x.simtype : lvl === 'mat' ? String(x.matcode) : x.group);
    const lab = (k) => (lvl === 'shop' ? (shops.get(k) || {}).name || k : lvl === 'emp' ? ((staff.get(k) || {}).name || k) : lvl === 'mat' ? String((mats.get(k) || {}).name || k).replace(/^TMH\d /, '').replace(/_VAS| MULTI/g, '') : k);
    const sub = (k, x) => (lvl === 'shop' ? x.area : lvl === 'emp' ? ((shops.get(String((staff.get(k) || {}).shop || x.shop)) || {}).name || '') : lvl === 'area' ? PCzone(x.area) : lvl === 'mat' ? x.group + ' · ฿' + PC.nf((mats.get(String(x.matcode)) || {}).price || 0) : lvl === 'sub' ? x.group : '');
    const m = new Map(), dc = new Map(), dp = new Map(); const T = { cu: 0, cn: 0, pu: 0, pn: 0 };
    for (const x of r) { if (s !== 'ALL' && x.group !== s) continue; if (sb !== 'ALL' && x.simtype !== sb) continue; const k = key(x); const a = m.get(k) || { key: k, label: lab(k), sub: sub(k, x), cu: 0, cn: 0, pu: 0, pn: 0, shops: new Set() };
      if (x.date >= I.from && x.date <= I.to) { a.cu += x.units; a.cn += x.net; T.cu += x.units; T.cn += x.net; if (x.units > 0) a.shops.add(x.shop); const d = dc.get(x.date) || { u: 0, n: 0 }; d.u += x.units; d.n += x.net; dc.set(x.date, d); }
      else { a.pu += x.units; a.pn += x.net; T.pu += x.units; T.pn += x.net; const d = dp.get(x.date) || { u: 0, n: 0 }; d.u += x.units; d.n += x.net; dp.set(x.date, d); }
      m.set(k, a); }
    const N = PC.isNet(); const rows = [...m.values()].map((a) => { const c = N ? a.cn : a.cu, pv = N ? a.pn : a.pu; return { ...a, shops: a.shops.size, c, pv, delta: c - pv, growth: I.pf && pv > 0 ? c / pv - 1 : null, share: (N ? T.cn : T.cu) ? c / (N ? T.cn : T.cu) : 0, asp: a.cu > 0 ? a.cn / a.cu : null }; })
      .filter((a) => a.cu !== 0 || a.cn !== 0 || a.pu !== 0 || a.pn !== 0).sort((a, b) => b.c - a.c);
    // target (all SIM PRE only)
    let tgt = null; const tg = PC.rows('targets'); const p = PC.P();
    if (tg && s === 'ALL' && PC.P().group === 'ALL') { const dim = (ds) => new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7), 0)).getUTCDate(); const tm = new Map();
      for (const t of tg) { const S = shops.get(String(t.shop)); if (!S || !PCin(S.area, p.area) || (p.stype !== 'ALL' && S.stype !== p.stype) || (p.shop !== 'ALL' && String(t.shop) !== p.shop)) continue; const k = t.month; const o = tm.get(k) || { u: 0, n: 0 }; o.u += +t.target_units || 0; o.n += +t.target_net || 0; tm.set(k, o); }
      let tu = 0, tn = 0; for (let d = I.from; d <= I.to; d = add(d, 1)) { const o = tm.get(d.slice(0, 7)); if (o) { tu += o.u / dim(d); tn += o.n / dim(d); } }
      const mo = tm.get(I.today.slice(0, 7)); tgt = { tu, tn, month: mo ? (N ? mo.n : mo.u) : null, mdays: dim(I.today), el: +I.today.slice(8, 10) }; }
    const v = { I, s, lvl, rows, T, N, dc, dp, tgt }; memo.set(k, v); return v; };
  const agg = () => { const I = info(); return I ? aggBy(I.lvl) : null; };
  return { info, period, isoW, agg, aggBy, base, simList, sim, subList, subSel, LV, add, diff, wRange };
})();
const saC = (A) => (A.N ? A.T.cn : A.T.cu), saP = (A) => (A.N ? A.T.pn : A.T.pu);
const saPct = (v) => (v == null ? '–' : (v > 0 ? '+' : v < 0 ? '−' : '') + PC.pf(Math.abs(v)));
const saCol = (v) => (v == null ? 'var(--color-fg-muted)' : v >= 0 ? 'var(--color-ok)' : 'var(--color-bad)');
const saLvlName = () => { const A = SA.agg(); return A ? (A.lvl === 'sub' && A.s !== 'ALL' ? 'ประเภทซิม (รุ่นย่อย) ใน ' + A.s : SA.LV[A.lvl]) : ''; };
dash.draw('f_saweek', (sel) => { const I = SA.info(); if (!I) return; const o = []; for (let w = I.cur.w; w >= 1; w--) { const [a, b] = SA.wRange(I.cur.y, w); o.push(new Option('Week ' + w + ' · ' + PC.day(a) + ' – ' + PC.day(b < I.today ? b : I.today), String(w))); } sel.replaceChildren(...o); sel.value = String(I.wk); sel.onchange = () => dash.setParams({ saweek: +sel.value }); });
dash.draw('f_sasim', (sel) => { const l = SA.simList(); const cur = SA.sim(); sel.replaceChildren(new Option('ทุกประเภทซิม', 'ALL'), ...l.map((g, i) => new Option(g + (i === 0 ? ' (ขายดีที่สุด)' : ' (อันดับ ' + (i + 1) + ')'), g))); sel.value = cur; sel.disabled = PC.P().group !== 'ALL'; sel.onchange = () => dash.setParams({ sasim: sel.value, sasub: 'ALL' }); });
dash.draw('f_sasub', (sel) => { const l = SA.subList(); const cur = SA.subSel(); sel.replaceChildren(new Option('ทุกรุ่นย่อย', 'ALL'), ...l.map((g) => new Option(g, g))); sel.value = cur; sel.onchange = () => dash.setParams({ sasub: sel.value }); });
dash.draw('sa_range', (el) => { const I = SA.info(); el.textContent = I ? I.label + ': ' + PC.day(I.from) + (I.to !== I.from ? ' – ' + PC.day(I.to) : '') + (I.plabel ? ' · เทียบกับ ' + I.plabel : ' · YTD ไม่มีข้อมูลปีก่อน จึงเทียบกับ Target') + ' · สัปดาห์นับจันทร์–อาทิตย์ (ISO)' : ''; });
for (const n of ['sa_lvl1', 'sa_lvl2', 'sa_lvl3']) dash.draw(n, (el) => { el.textContent = saLvlName(); });
dash.draw('sa_net', (el) => { const A = SA.agg(); el.textContent = A ? '฿' + PC.nf(Math.round(A.T.cn)) : '—'; });
dash.draw('sa_net_sub', (el) => { const A = SA.agg(); if (!A) { el.textContent = ''; return; } const g = A.I.pf && A.T.pn > 0 ? A.T.cn / A.T.pn - 1 : null; el.textContent = A.I.pf ? A.I.ps + ' ฿' + PC.nf(Math.round(A.T.pn)) + ' · ' + saPct(g) : 'ไม่มีช่วงเทียบ'; el.style.color = saCol(g); });
dash.draw('sa_qty', (el) => { const A = SA.agg(); el.textContent = A ? PC.nf(A.T.cu) : '—'; });
dash.draw('sa_qty_sub', (el) => { const A = SA.agg(); if (!A) { el.textContent = ''; return; } const g = A.I.pf && A.T.pu > 0 ? A.T.cu / A.T.pu - 1 : null; el.textContent = A.I.pf ? A.I.ps + ' ' + PC.nf(A.T.pu) + ' · ' + saPct(g) : ''; el.style.color = saCol(g); });
dash.draw('sa_asp', (el) => { const A = SA.agg(); el.textContent = A && A.T.cu > 0 ? '฿' + PC.nf(Math.round(A.T.cn / A.T.cu)) : '—'; });
dash.draw('sa_asp_sub', (el) => { const A = SA.agg(); if (!A) { el.textContent = ''; return; } const a1 = A.T.cu > 0 ? A.T.cn / A.T.cu : null, a0 = A.T.pu > 0 ? A.T.pn / A.T.pu : null; const g = a1 != null && a0 ? a1 / a0 - 1 : null; el.textContent = a0 ? A.I.ps + ' ฿' + PC.nf(Math.round(a0)) + ' · ' + saPct(g) : 'Net Amount ÷ QTY'; el.style.color = saCol(g); });
dash.draw('sa_tgt_l', (el) => { const A = SA.agg(); el.textContent = A && A.tgt ? (A.I.pd === 'mtd' ? 'คาดการณ์สิ้นเดือน เทียบ Target' : 'เทียบ Target ' + A.I.cs) : 'Target'; });
dash.draw('sa_tgt', (el) => { const A = SA.agg(); if (!A || !A.tgt) { el.textContent = '—'; el.style.color = ''; return; } const N = A.N; let v;
  if (A.I.pd === 'mtd' && A.tgt.month) v = (saC(A) / A.tgt.el) * A.tgt.mdays / A.tgt.month; else { const t = N ? A.tgt.tn : A.tgt.tu; v = t ? saC(A) / t : null; }
  el.textContent = v == null ? '—' : PC.pf(v); el.style.color = v == null ? '' : v >= 1 ? 'var(--color-ok)' : v >= 0.9 ? 'var(--color-warn)' : 'var(--color-bad)'; });
dash.draw('sa_tgt_sub', (el) => { const A = SA.agg(); if (!A || !A.tgt) { el.textContent = A && A.s !== 'ALL' ? 'Target มีเฉพาะซิม PRE รวมทุกประเภท (เลือก "ทุกประเภทซิม")' : ''; return; } const N = A.N, t = N ? A.tgt.tn : A.tgt.tu;
  el.textContent = A.I.pd === 'mtd' && A.tgt.month ? 'คาดการณ์สิ้นเดือน ' + PC.mfmt(Math.round((saC(A) / A.tgt.el) * A.tgt.mdays)) + ' / Target ' + PC.mfmt(Math.round(A.tgt.month)) : 'Target ' + A.I.cs + ' ' + PC.mfmt(Math.round(t)) + ' · ทำได้ ' + PC.mfmt(Math.round(saC(A))); });
// ranking bars with previous-period marker
dash.draw('c_sa_rank', (el) => { el.replaceChildren(); const A = SA.agg(); if (!A) return; const d = A.rows.slice(0, 15); if (!d.length) { el.append(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'ไม่มียอดขายในช่วงที่เลือก' })); return; }
  const max = Math.max(1, ...d.map((x) => Math.max(x.c, x.pv)));
  for (const x of d) { const row = document.createElement('div'); row.className = 'pc-hrow'; const l = document.createElement('span'); l.className = 'l'; l.textContent = x.label; l.title = x.label + (x.sub ? ' · ' + x.sub : '');
    const t = document.createElement('span'); t.className = 't'; t.style.position = 'relative'; const f = document.createElement('span'); f.className = 'f'; f.style.display = 'block'; f.style.width = Math.max(0, x.c / max) * 100 + '%'; f.style.background = dash.colors[0]; t.append(f);
    if (A.I.pf) { const mk = document.createElement('span'); mk.style.cssText = 'position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--color-fg);left:' + Math.max(0, Math.min(100, (x.pv / max) * 100)) + '%'; mk.title = ((SA.info() || {}).ps || '') + ' ' + PC.mfmt(Math.round(x.pv)); t.append(mk); }
    const v = document.createElement('span'); v.className = 'v'; v.append(PC.mfmt(Math.round(x.c)) + ' · '); const g = document.createElement('b'); g.textContent = A.I.pf ? saPct(x.growth) : PC.pf(x.share); g.style.color = A.I.pf ? saCol(x.growth) : ''; v.append(g);
    row.append(l, t, v); el.append(row); } });
// SVG helpers
const saSvg = (el, H) => { el.replaceChildren(); const W = Math.max(280, el.clientWidth); const svg = d3.select(el).append('svg').attr('width', '100%').attr('viewBox', `0 0 ${W} ${H}`); return { svg, W, H }; };
const saTip = (el) => { const tip = document.createElement('div'); tip.className = 'pc-tip'; tip.hidden = true; el.append(tip); return (ev, lines) => { if (!lines) { tip.hidden = true; return; } tip.hidden = false; tip.replaceChildren(...lines.flatMap((l, i) => (i ? [document.createElement('br'), l] : [l]))); const r = el.getBoundingClientRect(); let lx = ev.clientX - r.left + 12; if (lx + tip.offsetWidth > r.width) lx = ev.clientX - r.left - tip.offsetWidth - 12; tip.style.left = Math.max(0, lx) + 'px'; tip.style.top = Math.max(0, ev.clientY - r.top - 40) + 'px'; }; };
const saFmtAx = (v) => (Math.abs(v) >= 1e6 ? d3.format('.3~s')(v).replace('G', 'B') : Math.abs(v) >= 1e4 ? d3.format('.3~s')(v) : PC.nf(Math.round(v)));
dash.draw('c_sa_pvm', (el) => { const A = SA.agg(); if (!A) { el.replaceChildren(); return; } if (!A.I.pf) { el.replaceChildren(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'YTD ไม่มีข้อมูลปีก่อนให้เทียบ เลือก Today / Week / MTD เพื่อดูว่ายอดเปลี่ยนเพราะจำนวนชิ้นหรือราคา' })); return; }
  const T = A.T, asp0 = T.pu > 0 ? T.pn / T.pu : 0, vol = (T.cu - T.pu) * asp0, pm = T.cn - T.pn - vol;
  const steps = [[(SA.info() || {}).ps || 'Prev', 0, T.pn, 'base'], ['จำนวนชิ้น', T.pn, T.pn + vol, vol >= 0 ? 'up' : 'down'], ['ราคา/สัดส่วน', T.pn + vol, T.cn, pm >= 0 ? 'up' : 'down'], [(SA.info() || {}).cs || 'Now', 0, T.cn, 'base']];
  const { svg, W, H } = saSvg(el, 240); const tip = saTip(el); const lo = Math.min(0, ...steps.map((s) => Math.min(s[1], s[2]))), hi = Math.max(...steps.map((s) => Math.max(s[1], s[2])));
  const y = d3.scaleLinear([lo, hi * 1.08], [H - 28, 12]).nice(); const x = d3.scaleBand(steps.map((s) => s[0]), [56, W - 8]).padding(0.35);
  svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', 56).attr('x2', W - 8).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', 50).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text(saFmtAx);
  const col = { base: dash.colors[0], up: 'var(--color-ok)', down: 'var(--color-bad)' };
  const g = svg.append('g').selectAll('g').data(steps).join('g');
  g.append('rect').attr('x', (s) => x(s[0])).attr('width', x.bandwidth()).attr('y', (s) => y(Math.max(s[1], s[2]))).attr('height', (s) => Math.max(1, Math.abs(y(s[1]) - y(s[2])))).attr('rx', 3).attr('fill', (s) => col[s[3]])
    .on('pointerdown pointermove', (ev, s) => tip(ev, [s[0], (s[3] === 'base' ? '฿' : (s[2] - s[1] >= 0 ? '+฿' : '−฿')) + PC.nf(Math.round(Math.abs(s[3] === 'base' ? s[2] : s[2] - s[1])))])).on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip(ev, null); });
  g.append('text').attr('x', (s) => x(s[0]) + x.bandwidth() / 2).attr('y', (s) => y(Math.max(s[1], s[2])) - 5).attr('text-anchor', 'middle').attr('font-size', 11).attr('font-weight', 600).attr('fill', 'var(--color-fg)')
    .text((s) => (s[3] === 'base' ? saFmtAx(s[2]) : (s[2] - s[1] >= 0 ? '+' : '−') + saFmtAx(Math.abs(s[2] - s[1]))));
  svg.append('g').selectAll('text').data(steps).join('text').attr('x', (s) => x(s[0]) + x.bandwidth() / 2).attr('y', H - 8).attr('text-anchor', 'middle').attr('font-size', 12).attr('fill', 'var(--color-fg-muted)').text((s) => s[0]);
  svg.append('line').attr('x1', 56).attr('x2', W - 8).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', 'var(--cds-chart-axis)'); });
dash.draw('c_sa_trend', (el) => { const A = SA.agg(); if (!A) { el.replaceChildren(); return; } const N = A.N; const n = SA.diff(A.I.from, A.I.to) + 1;
  const cur = d3.range(n).map((i) => { const d = SA.add(A.I.from, i); const v = A.dc.get(d); return { i, d, v: v ? (N ? v.n : v.u) : 0 }; });
  const prv = A.I.pf ? d3.range(SA.diff(A.I.pf, A.I.pt) + 1).map((i) => { const d = SA.add(A.I.pf, i); const v = A.dp.get(d); return { i, d, v: v ? (N ? v.n : v.u) : 0 }; }) : [];
  const { svg, W, H } = saSvg(el, 240); const tip = saTip(el); const all = cur.concat(prv); const y = d3.scaleLinear([0, (d3.max(all, (d) => d.v) || 1) * 1.1], [H - 24, 10]).nice();
  if (n === 1) { const data = [{ k: (SA.info() || {}).cs || '', v: cur[0].v, c: dash.colors[0] }, ...(prv.length ? [{ k: (SA.info() || {}).ps || '', v: prv[0].v, c: 'var(--cds-chart-muted)' }] : [])]; const x = d3.scaleBand(data.map((d) => d.k), [56, W - 8]).padding(0.4);
    svg.append('g').selectAll('rect').data(data).join('rect').attr('x', (d) => x(d.k)).attr('width', x.bandwidth()).attr('y', (d) => y(d.v)).attr('height', (d) => y(0) - y(d.v)).attr('rx', 3).attr('fill', (d) => d.c);
    svg.append('g').selectAll('text').data(data).join('text').attr('x', (d) => x(d.k) + x.bandwidth() / 2).attr('y', (d) => y(d.v) - 5).attr('text-anchor', 'middle').attr('font-size', 12).attr('font-weight', 600).attr('fill', 'var(--color-fg)').text((d) => PC.mfmt(Math.round(d.v)));
    svg.append('g').selectAll('text.l').data(data).join('text').attr('x', (d) => x(d.k) + x.bandwidth() / 2).attr('y', H - 6).attr('text-anchor', 'middle').attr('font-size', 12).attr('fill', 'var(--color-fg-muted)').text((d) => d.k); return; }
  const x = d3.scaleLinear([0, Math.max(n, prv.length) - 1], [56, W - 10]);
  svg.append('g').selectAll('line').data(y.ticks(4)).join('line').attr('x1', 56).attr('x2', W - 10).attr('y1', (d) => y(d)).attr('y2', (d) => y(d)).attr('stroke', 'var(--cds-chart-grid)');
  svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', 50).attr('y', (d) => y(d) + 4).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text(saFmtAx);
  const every = Math.max(1, Math.ceil(n / Math.floor((W - 66) / 46)));
  svg.append('g').selectAll('text').data(cur.filter((d, i) => i % every === 0)).join('text').attr('x', (d) => x(d.i)).attr('y', H - 6).attr('text-anchor', 'middle').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text((d) => +d.d.slice(8, 10) + '/' + +d.d.slice(5, 7));
  const line = d3.line().x((d) => x(d.i)).y((d) => y(d.v));
  if (prv.length) svg.append('path').attr('d', line(prv)).attr('fill', 'none').attr('stroke', 'var(--color-fg-muted)').attr('stroke-dasharray', '4 4').attr('stroke-width', 1.5);
  svg.append('path').attr('d', line(cur)).attr('fill', 'none').attr('stroke', dash.colors[0]).attr('stroke-width', 2.5);
  svg.append('g').selectAll('circle').data(cur).join('circle').attr('cx', (d) => x(d.i)).attr('cy', (d) => y(d.v)).attr('r', n > 60 ? 1.5 : 3).attr('fill', dash.colors[0]);
  svg.append('rect').attr('x', 56).attr('y', 0).attr('width', W - 66).attr('height', H - 24).attr('fill', 'transparent').on('pointerdown pointermove', (ev) => { const [mx] = d3.pointer(ev); const i = Math.max(0, Math.min(n - 1, Math.round(x.invert(mx)))); const c = cur[i], q = prv[i];
    tip(ev, [PC.day(c.d) + ' · ' + PC.mfmt(Math.round(c.v)), ...(q ? [((SA.info() || {}).ps || '') + ' ' + PC.day(q.d) + ' · ' + PC.mfmt(Math.round(q.v))] : [])]); }).on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip(ev, null); }); });
dash.draw('c_sa_pareto', (el) => { const A = SA.agg(); if (!A) { el.replaceChildren(); return; } const d = A.rows.filter((x) => x.c > 0); const tot = d3.sum(d, (x) => x.c); if (!d.length || !tot) { el.replaceChildren(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'ไม่มียอดขายในช่วงที่เลือก' })); return; }
  let c = 0; const data = d.map((x, i) => { c += x.c; return { ...x, i, cum: c / tot }; });
  const { svg, W, H } = saSvg(el, 240); const tip = saTip(el); const x = d3.scaleBand(data.map((x) => x.i), [56, W - 40]).padding(data.length > 40 ? 0.05 : 0.2); const y = d3.scaleLinear([0, data[0].c * 1.05], [H - 24, 10]).nice(); const y2 = d3.scaleLinear([0, 1], [H - 24, 10]);
  svg.append('g').selectAll('text').data(y.ticks(4)).join('text').attr('x', 50).attr('y', (v) => y(v) + 4).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text(saFmtAx);
  svg.append('g').selectAll('text').data([0, 0.5, 0.8, 1]).join('text').attr('x', W - 36).attr('y', (v) => y2(v) + 4).attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text((v) => Math.round(v * 100) + '%');
  svg.append('line').attr('x1', 56).attr('x2', W - 40).attr('y1', y2(0.8)).attr('y2', y2(0.8)).attr('stroke', 'var(--color-warn)').attr('stroke-dasharray', '4 4');
  const k80 = data.findIndex((x) => x.cum >= 0.8);
  svg.append('g').selectAll('rect').data(data).join('rect').attr('x', (v) => x(v.i)).attr('width', x.bandwidth()).attr('y', (v) => y(v.c)).attr('height', (v) => y(0) - y(v.c)).attr('fill', (v) => (v.i <= k80 ? dash.colors[0] : 'var(--cds-chart-muted)'))
    .on('pointerdown pointermove', (ev, v) => tip(ev, [(v.i + 1) + '. ' + v.label, PC.mfmt(Math.round(v.c)) + ' · สะสม ' + PC.pf(v.cum)])).on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip(ev, null); });
  svg.append('path').attr('d', d3.line().x((v) => x(v.i) + x.bandwidth() / 2).y((v) => y2(v.cum))(data)).attr('fill', 'none').attr('stroke', 'var(--color-fg)').attr('stroke-width', 1.5);
  svg.append('text').attr('x', 60).attr('y', H - 6).attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text((k80 + 1) + ' จาก ' + data.length + ' รายการ (' + PC.pf((k80 + 1) / data.length) + ') ทำยอด 80%'); });
dash.draw('c_sa_contrib', (el) => { el.replaceChildren(); const A = SA.agg(); if (!A) return; if (!A.I.pf) { el.append(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'YTD ไม่มีข้อมูลปีก่อนให้เทียบ' })); return; }
  const up = A.rows.filter((x) => x.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 8), dn = A.rows.filter((x) => x.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 8); const max = Math.max(1, ...[...up, ...dn].map((x) => Math.abs(x.delta)));
  const tot = saC(A) - saP(A);
  for (const [lst, ttl] of [[up, 'เพิ่มขึ้นมากที่สุด'], [dn, 'ลดลงมากที่สุด']]) { const h = document.createElement('h4'); h.className = 'pc-h4'; h.textContent = ttl + (lst.length ? '' : ' — ไม่มี'); el.append(h);
    for (const x of lst) { const row = document.createElement('div'); row.className = 'pc-hrow'; const l = document.createElement('span'); l.className = 'l'; l.textContent = x.label; l.title = x.label + (x.sub ? ' · ' + x.sub : '');
      const t = document.createElement('span'); t.className = 't'; const f = document.createElement('span'); f.className = 'f'; f.style.display = 'block'; f.style.width = (Math.abs(x.delta) / max) * 100 + '%'; f.style.background = x.delta >= 0 ? 'var(--color-ok)' : 'var(--color-bad)'; t.append(f);
      const v = document.createElement('span'); v.className = 'v'; v.textContent = (x.delta >= 0 ? '+' : '−') + PC.mfmt(Math.round(Math.abs(x.delta))) + (tot ? ' · ' + PC.pf(Math.abs(x.delta / tot)) + ' ของส่วนต่างรวม' : ''); row.append(l, t, v); el.append(row); } } });
const QTH = { Star: 'ดาวเด่น', 'Cash Cow': 'ฐานหลัก', 'Question Mark': 'ดาวรุ่ง', Dog: 'ต้องฟื้นฟู', '-': '-' };
const QADV = { Star: 'รักษามาตรฐานและขยายผล', 'Cash Cow': 'ยอดหลักแต่โตช้า ต้องกระตุ้น', 'Question Mark': 'กำลังโต ควรลงทุนเพิ่ม', Dog: 'หาสาเหตุและทำแผนแก้ไข' };
const saQuad = (A) => { if (!A.I.pf) return () => '-'; const n = A.rows.filter((x) => x.c > 0).length || 1; const g0 = saP(A) > 0 ? saC(A) / saP(A) - 1 : 0; return (x) => { const hs = x.share >= 1 / n, hg = x.growth == null ? true : x.growth >= g0; return hs && hg ? 'Star' : hs ? 'Cash Cow' : hg ? 'Question Mark' : 'Dog'; }; };
dash.draw('c_sa_bcg', (el) => { const A = SA.agg(); if (!A) { el.replaceChildren(); return; } if (!A.I.pf) { el.replaceChildren(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'YTD ไม่มีข้อมูลปีก่อน จึงคำนวณการเติบโตไม่ได้' })); return; }
  const d = A.rows.filter((x) => x.c > 0 && x.growth != null); if (!d.length) { el.replaceChildren(Object.assign(document.createElement('p'), { className: 'pc-note', textContent: 'ข้อมูลไม่พอสำหรับจัดกลุ่ม' })); return; }
  const { svg, W, H } = saSvg(el, 280); const tip = saTip(el); const n = A.rows.filter((x) => x.c > 0).length; const g0 = saP(A) > 0 ? saC(A) / saP(A) - 1 : 0; const q = saQuad(A);
  const gx = d.map((v) => Math.max(-1, Math.min(2, v.growth))); const x = d3.scaleLinear([0, d3.max(d, (v) => v.share) * 1.1], [56, W - 12]); const y = d3.scaleLinear([Math.min(-0.2, d3.min(gx)), Math.max(0.2, d3.max(gx))], [H - 28, 12]).nice(); const r = d3.scaleSqrt([0, d3.max(d, (v) => v.c)], [3, 18]);
  svg.append('g').selectAll('text').data(y.ticks(5)).join('text').attr('x', 50).attr('y', (v) => y(v) + 4).attr('text-anchor', 'end').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text((v) => Math.round(v * 100) + '%');
  svg.append('g').selectAll('text').data(x.ticks(4)).join('text').attr('x', (v) => x(v)).attr('y', H - 10).attr('text-anchor', 'middle').attr('font-size', 11).attr('fill', 'var(--color-fg-muted)').text((v) => Math.round(v * 1000) / 10 + '%');
  svg.append('line').attr('x1', x(1 / n)).attr('x2', x(1 / n)).attr('y1', 12).attr('y2', H - 28).attr('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '4 4');
  svg.append('line').attr('x1', 56).attr('x2', W - 12).attr('y1', y(g0)).attr('y2', y(g0)).attr('stroke', 'var(--cds-chart-axis)').attr('stroke-dasharray', '4 4');
  for (const [t, xx, yy, a] of [['ดาวเด่น', W - 14, 24, 'end'], ['ดาวรุ่ง', 60, 24, 'start'], ['ฐานหลัก', W - 14, H - 34, 'end'], ['ต้องฟื้นฟู', 60, H - 34, 'start']]) svg.append('text').attr('x', xx).attr('y', yy).attr('text-anchor', a).attr('font-size', 11).attr('font-weight', 600).attr('fill', 'var(--color-fg-muted)').text(t);
  const QC = { Star: 'var(--color-ok)', 'Cash Cow': dash.colors[0], 'Question Mark': 'var(--color-warn)', Dog: 'var(--color-bad)' };
  svg.append('g').selectAll('circle').data(d).join('circle').attr('cx', (v) => x(v.share)).attr('cy', (v) => y(Math.max(-1, Math.min(2, v.growth)))).attr('r', (v) => r(v.c)).attr('fill', (v) => QC[q(v)]).attr('fill-opacity', 0.55).attr('stroke', (v) => QC[q(v)])
    .on('pointerdown pointermove', (ev, v) => tip(ev, [v.label, QTH[q(v)] + ' — ' + QADV[q(v)], 'สัดส่วน ' + PC.pf(v.share) + ' · โต ' + saPct(v.growth) + ' · ' + PC.mfmt(Math.round(v.c))])).on('pointerleave', (ev) => { if (ev.pointerType === 'mouse') tip(ev, null); });
  if (d.length <= 25) svg.append('g').selectAll('text').data(d.slice(0, 10)).join('text').attr('x', (v) => x(v.share) + r(v.c) + 3).attr('y', (v) => y(Math.max(-1, Math.min(2, v.growth))) + 4).attr('font-size', 10).attr('fill', 'var(--color-fg)').text((v) => String(v.label).replace(/^True (Shop|shop|Move Shop) /, '').slice(0, 18)); });
dash.draw('tb_sa', (el) => { const A = SA.agg(); const q = A ? saQuad(A) : null; const rows = A && A.rows.map((x, i) => ({ ...x, rank: i + 1, quad: QTH[q(x)], cn: Math.round(x.cn), pn: Math.round(x.pn), asp: x.asp == null ? null : Math.round(x.asp), d: Math.round(x.delta) }));
  const lv = A ? A.lvl : 'zone';
  PC.table(el, 'tb_sa', rows, { key: ['key'], def: 'rank', dir: 1, limit: 2000, cols: [
    { f: 'rank', label: '#', num: true, fmt: PC.nf }, { f: 'label', label: saLvlName(), wrap: true }, ...(['shop', 'emp', 'area', 'mat', 'sub'].includes(lv) ? [{ f: 'sub', label: lv === 'emp' ? 'สาขาหลัก' : lv === 'shop' ? 'Area' : lv === 'mat' ? 'Type Sim · ราคา' : lv === 'sub' ? 'Type Sim' : 'Region', wrap: lv === 'shop' || lv === 'emp' }] : []),
    { f: 'cn', label: 'Net Amount', num: true, fmt: PC.nf, bar: A && A.N }, { f: 'cu', label: 'QTY', num: true, fmt: PC.nf, bar: A && !A.N }, { f: 'share', label: '% สัดส่วน', num: true, fmt: PC.pf }, { f: 'asp', label: 'ราคาเฉลี่ย/ชิ้น', num: true, fmt: PC.nf },
    ...(A && A.I.pf ? [{ f: 'pn', label: 'Net ' + A.I.ps, num: true, fmt: PC.nf }, { f: 'pu', label: 'QTY ' + A.I.ps, num: true, fmt: PC.nf }, { f: 'growth', label: '% เปลี่ยนแปลง', num: true, pill: (d) => (d.growth == null ? ['mute', 'ใหม่'] : [d.growth >= 0 ? 'ok' : d.growth > -0.1 ? 'warn' : 'bad', saPct(d.growth)]) },
      { f: 'd', label: 'ส่วนต่าง', num: true, fmt: (v) => (v > 0 ? '+' : '') + PC.nf(v) }, { f: 'quad', label: 'กลุ่มผลงาน' }] : []),
    ...(lv !== 'emp' ? [{ f: 'shops', label: 'สาขาที่ขาย', num: true, fmt: PC.nf }] : []) ] }); });
dash.draw('sa_alerts', (el) => { el.replaceChildren(); const S = SA.aggBy('shop'), E = SA.aggBy('emp'), M = SA.aggBy('mat'); if (!S || !E || !M) return; const I = S.I, N = S.N; const sh = (s) => String(s).replace(/^True (Shop|shop|Move Shop) /, '');
  const box = (cls, title, items, empty) => { const b = document.createElement('div'); b.className = 'pc-abox ' + cls; const h = document.createElement('h4'); h.textContent = title; b.append(h); const ol = document.createElement('ol');
    for (const parts of items) { const li = document.createElement('li'); for (const p of parts) { if (Array.isArray(p)) { const x = document.createElement('b'); x.textContent = p[0]; if (p[1]) x.style.color = p[1]; li.append(x); } else if (p && p.m) { const x = document.createElement('span'); x.className = 'm'; x.textContent = p.m; li.append(x); } else li.append(p); } ol.append(li); }
    if (!items.length) { const li = document.createElement('li'); li.className = 'm'; li.textContent = empty; ol.append(li); } b.append(ol); el.append(b); };
  const raw = SA.base() || []; const s = S.s; const sb = SA.subSel(); const inCur = (x) => x.date >= I.from && x.date <= I.to && (s === 'ALL' || x.group === s) && (sb === 'ALL' || x.simtype === sb);
  const shopMat = new Map(), shopEmp = new Map(); for (const x of raw) { if (!inCur(x)) continue; const k = String(x.shop), v = N ? x.net : x.units; const a = shopMat.get(k) || new Map(); a.set(String(x.matcode), (a.get(String(x.matcode)) || 0) + v); shopMat.set(k, a); const e = shopEmp.get(k) || new Map(); e.set(String(x.emp), (e.get(String(x.emp)) || 0) + v); shopEmp.set(k, e); }
  const matName = new Map(M.rows.map((x) => [x.key, x.label])), matShare = new Map(M.rows.map((x) => [x.key, x.share])), empName = new Map(E.rows.map((x) => [x.key, x.label]));
  const aspAll = S.T.cu > 0 ? S.T.cn / S.T.cu : 0; const g0 = I.pf && saP(S) > 0 ? saC(S) / saP(S) - 1 : null; const med = d3.median(S.rows.filter((x) => x.c > 0), (x) => x.c) || 0;
  // 1) model shops
  const good = S.rows.filter((x) => x.c > 0 && x.c >= med && (g0 == null || (x.growth != null && x.growth >= g0))).sort((a, b) => (I.pf ? b.delta - a.delta : b.c - a.c)).slice(0, 5);
  box('good', 'สาขาที่ทำได้ดี (ต้นแบบ)', good.map((x) => { const mm = [...(shopMat.get(x.key) || new Map()).entries()].sort((a, b) => b[1] - a[1]); const tot = d3.sum(mm, (m) => m[1]) || 1;
    const idx = mm.map(([k, v]) => ({ k, sh: v / tot, ix: (v / tot) / Math.max(0.001, matShare.get(k) || 0) })).filter((m) => m.sh >= 0.05).sort((a, b) => b.ix - a.ix)[0];
    const top = mm[0]; const em = [...(shopEmp.get(x.key) || new Map()).entries()].sort((a, b) => b[1] - a[1])[0];
    return [[sh(x.label)], ' ' + PC.mfmt(Math.round(x.c)) + (I.pf ? ' (' + saPct(x.growth) + ')' : ''), { m: ' · ราคาเฉลี่ย ฿' + PC.nf(Math.round(x.asp || 0)) + (aspAll ? (x.asp > aspAll * 1.1 ? ' สูงกว่าเฉลี่ย' : x.asp < aspAll * 0.9 ? ' ต่ำกว่าเฉลี่ย' : '') : '') },
      document.createElement('br'), { m: 'ถอดแบบ: ' + (top ? 'ขาย ' + matName.get(top[0]) + ' มากสุด ' + PC.pf(top[1] / tot) : '') + (idx && idx.ix > 1.3 && (!top || idx.k !== top[0]) ? ' · เน้น ' + matName.get(idx.k) + ' ' + PC.pf(idx.sh) + ' (ค่าเฉลี่ย ' + PC.pf(matShare.get(idx.k) || 0) + ')' : '') + (em ? ' · พนักงานหลัก ' + (empName.get(em[0]) || em[0]) + ' (' + PC.pf(em[1] / tot) + ' ของสาขา)' : '') }]; }), 'ยังไม่มีสาขาที่โดดเด่นในช่วงที่เลือก');
  // 2) top staff
  const te = E.rows.filter((x) => x.c > 0).slice(0, 5);
  box('good', 'พนักงานที่ขายได้ดี', te.map((x) => [[x.label], ' ' + PC.mfmt(Math.round(x.c)) + ' · ' + PC.nf(x.cu) + ' ชิ้น', { m: ' · ' + sh(x.sub || '') + (I.pf ? ' · ' + saPct(x.growth) : '') + ' · ราคาเฉลี่ย ฿' + PC.nf(Math.round(x.asp || 0)) }]), 'ไม่มีข้อมูล');
  // 3) SIM items
  const minC = saC(M) * 0.01; const topM = M.rows.filter((x) => x.c > 0).slice(0, 3); const rising = I.pf ? M.rows.filter((x) => x.c >= minC && x.growth != null && x.growth > 0.1).sort((a, b) => b.growth - a.growth).slice(0, 3) : [];
  box('info', 'ชนิดซิมที่ขายได้ดี / กำลังโต', [...topM.map((x) => [['ขายดี: ' + x.label], ' ' + PC.mfmt(Math.round(x.c)) + ' · ' + PC.pf(x.share), { m: ' · ' + x.sub + (I.pf ? ' · ' + saPct(x.growth) : '') }]),
    ...rising.map((x) => [['กำลังโต: ' + x.label, 'var(--color-ok)'], ' ' + saPct(x.growth), { m: ' · ' + PC.mfmt(Math.round(x.c)) + ' · ' + x.sub + ' → เตรียม Stock ให้พอ' }])], 'ไม่มีข้อมูล');
  // 4) watch / improve
  const W = [];
  if (I.pf) { S.rows.filter((x) => x.delta < 0 && x.pv > 0).sort((a, b) => a.delta - b.delta).slice(0, 4).forEach((x) => W.push([['สาขา ' + sh(x.label), 'var(--color-bad)'], ' ' + saPct(x.growth) + ' (−' + PC.mfmt(Math.round(-x.delta)) + ')', { m: ' → ตรวจ Stock / พนักงาน / Traffic' }]));
    E.rows.filter((x) => x.delta < 0 && x.pv >= med / 3).sort((a, b) => a.delta - b.delta).slice(0, 2).forEach((x) => W.push([['พนักงาน ' + x.label, 'var(--color-bad)'], ' ' + saPct(x.growth), { m: ' · ' + sh(x.sub || '') + ' → โค้ช/ทบทวนเป้ารายบุคคล' }]));
    M.rows.filter((x) => x.pv >= minC && x.growth != null && x.growth < -0.15).sort((a, b) => a.delta - b.delta).slice(0, 2).forEach((x) => W.push([['ซิม ' + x.label, 'var(--color-warn)'], ' ' + saPct(x.growth), { m: ' · ' + x.sub + ' → เช็ก Stock ขาด/ราคา/โปรโมชัน' }])); }
  if (aspAll) S.rows.filter((x) => x.cu >= 10 && x.asp != null && x.asp < aspAll * 0.7).sort((a, b) => a.asp - b.asp).slice(0, 2).forEach((x) => W.push([['ราคาเฉลี่ยต่ำ: ' + sh(x.label), 'var(--color-warn)'], ' ฿' + PC.nf(Math.round(x.asp)) + ' (เฉลี่ย ฿' + PC.nf(Math.round(aspAll)) + ')', { m: ' → แนะนำแพ็กเกจราคาสูง/ระยะยาว' }]));
  const tg = PC.rows('targets'), shopsD = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
  if (tg && s === 'ALL' && PC.P().group === 'ALL') { const dim = (ds) => new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7), 0)).getUTCDate(); const tm = new Map(); for (const t of tg) tm.set(t.month + '|' + t.shop, N ? +t.target_net || 0 : +t.target_units || 0);
    const low = S.rows.map((x) => { let tt = 0; for (let d = I.from; d <= I.to; d = SA.add(d, 1)) tt += (tm.get(d.slice(0, 7) + '|' + x.key) || 0) / dim(d); return { ...x, tt, at: tt > 0 ? x.c / tt : null }; }).filter((x) => x.at != null && x.tt >= 1 && x.at < 0.7).sort((a, b) => a.at - b.at).slice(0, 3);
    low.forEach((x) => W.push([['ต่ำกว่า Target: ' + sh(x.label), 'var(--color-bad)'], ' ' + PC.pf(x.at) + ' ของ Target ' + ((SA.info() || {}).cs || ''), { m: ' → วางแผนเร่งยอด/กระจาย Stock' }])); }
  box('watch', 'ต้องจับตา / Improve', W, 'ไม่มีกลุ่มที่น่ากังวลในช่วงที่เลือก');
});
dash.draw('sa_text', (el) => { el.replaceChildren(); const A = SA.agg(); if (!A) return; const li = (parts) => { const l = document.createElement('li'); for (const p of parts) { if (Array.isArray(p)) { const b = document.createElement('b'); b.textContent = p[0]; if (p[1]) b.style.color = p[1]; l.append(b); } else l.append(p); } el.append(l); };
  const T = A.T, N = A.N, I = A.I, cur = saC(A), prv = saP(A), lvn = saLvlName(); const sh = (s) => String(s).replace(/^True (Shop|shop|Move Shop) /, '');
  if (!A.rows.length) { li(['ไม่มียอดขายในช่วงที่เลือกตามตัวกรอง']); return; }
  li([I.label + (A.s !== 'ALL' ? ' · ' + A.s : '') + ': Net Amount ', ['฿' + PC.nf(Math.round(T.cn))], ' จาก ', [PC.nf(T.cu) + ' ชิ้น'], ' ราคาเฉลี่ย ', ['฿' + PC.nf(T.cu ? Math.round(T.cn / T.cu) : 0)],
    ...(I.pf ? [' · เทียบ ' + I.ps + ' ', [saPct(prv > 0 ? cur / prv - 1 : null), saCol(prv > 0 ? cur / prv - 1 : null)], ' (' + (cur - prv >= 0 ? '+' : '−') + PC.mfmt(Math.round(Math.abs(cur - prv))) + ')'] : [])]);
  if (I.pf && T.pu > 0) { const asp0 = T.pn / T.pu, vol = (T.cu - T.pu) * asp0, pm = T.cn - T.pn - vol; const main = Math.abs(vol) >= Math.abs(pm) ? 'จำนวนชิ้นที่ขายได้' : 'ราคาเฉลี่ยต่อชิ้น/สัดส่วนสินค้า';
    li(['ยอดเปลี่ยนเพราะอะไร: ยอดขายเปลี่ยน ', [(T.cn - T.pn >= 0 ? '+' : '−') + '฿' + PC.nf(Math.round(Math.abs(T.cn - T.pn)))], ' มาจากจำนวนชิ้น ', [(vol >= 0 ? '+' : '−') + '฿' + PC.nf(Math.round(Math.abs(vol))), saCol(vol)], ' และราคา/สัดส่วนสินค้า ', [(pm >= 0 ? '+' : '−') + '฿' + PC.nf(Math.round(Math.abs(pm))), saCol(pm)], ' → ตัวขับหลักคือ ', [main],
      pm < 0 && vol > 0 ? ' (ขายได้ชิ้นมากขึ้นแต่เป็นซิมราคาต่ำลง ควรดันซิมราคาสูง/แพ็กเกจยาว)' : pm > 0 && vol < 0 ? ' (ชิ้นลดลงแต่ขายซิมราคาสูงได้มากขึ้น ควรเพิ่ม Traffic/จำนวนชิ้น)' : '']); }
  if (A.tgt) { const t = N ? A.tgt.tn : A.tgt.tu; if (I.pd === 'mtd' && A.tgt.month) { const proj = (cur / A.tgt.el) * A.tgt.mdays, need = Math.max(0, (A.tgt.month - cur) / Math.max(1, A.tgt.mdays - A.tgt.el));
      li(['คาดการณ์สิ้นเดือน: ถ้าขายในอัตราเดิม สิ้นเดือนจะได้ ', [PC.mfmt(Math.round(proj))], ' = ', [PC.pf(proj / A.tgt.month), proj >= A.tgt.month ? 'var(--color-ok)' : 'var(--color-bad)'], ' ของ Target เดือน', proj >= A.tgt.month ? ' (คาดว่าทำได้ตามเป้า)' : ' · ต้องทำเพิ่มวันละ ' + PC.mfmt(Math.round(need)) + ' ในวันที่เหลือ']); }
    else if (t) li(['เทียบ Target ' + ((SA.info() || {}).cs || '') + ' (เฉลี่ยตามวัน): ทำได้ ', [PC.pf(cur / t), cur >= t ? 'var(--color-ok)' : 'var(--color-bad)'], ' (' + PC.mfmt(Math.round(cur)) + ' / ' + PC.mfmt(Math.round(t)) + ')']); }
  const pos = A.rows.filter((x) => x.c > 0); let c = 0, k = 0; const tot = d3.sum(pos, (x) => x.c); for (const x of pos) { c += x.c; k++; if (c / tot >= 0.8) break; }
  if (pos.length > 2) li(['กฎ 80/20: ', [k + ' จาก ' + pos.length + ' ' + lvn], ' (' + PC.pf(k / pos.length) + ') ทำยอด 80% ', k / pos.length <= 0.3 ? '→ ยอดกระจุกตัวสูง ควรดูแลกลุ่มหลักใกล้ชิดและพัฒนากลุ่มที่เหลือ' : '→ ยอดกระจายตัวดี', ' · อันดับ 1 คือ ', [sh(pos[0].label)], ' (' + PC.pf(pos[0].share) + ')']);
  if (I.pf) { const up = A.rows.filter((x) => x.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3), dn = A.rows.filter((x) => x.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 3);
    if (up.length) li(['ดันยอดขึ้นมากที่สุด: ', ...up.flatMap((x, i) => [(i ? ' · ' : ''), [sh(x.label)], ' +' + PC.mfmt(Math.round(x.delta)) + (x.growth != null ? ' (' + saPct(x.growth) + ')' : '')])]);
    if (dn.length) li(['ฉุดยอดลงมากที่สุด: ', ...dn.flatMap((x, i) => [(i ? ' · ' : ''), [sh(x.label), 'var(--color-bad)'], ' −' + PC.mfmt(Math.round(-x.delta)) + (x.growth != null ? ' (' + saPct(x.growth) + ')' : '')]), ' → ควรตรวจสาเหตุ (Stock, พนักงาน, Traffic)']);
    const q = saQuad(A); const grp = d3.group(A.rows.filter((x) => x.c > 0), q); const nm = (g) => (grp.get(g) || []).slice(0, 3).map((x) => sh(x.label)).join(', ');
    const cnt = (g) => (grp.get(g) || []).length;
    li(['จัดกลุ่มผลงาน: ', ['ดาวเด่น ' + cnt('Star'), 'var(--color-ok)'], cnt('Star') ? ' (' + nm('Star') + ') → รักษามาตรฐาน ใช้เป็นต้นแบบและขยายผล' : '']);
    if (cnt('Cash Cow')) li([['ฐานหลัก ' + cnt('Cash Cow'), '#3b7dd8'], ' (' + nm('Cash Cow') + ') → ยอดใหญ่แต่โตช้ากว่าค่าเฉลี่ย ควรกระตุ้นด้วยโปรโมชันและดูแล Stock ให้พอขาย']);
    if (cnt('Question Mark')) li([['ดาวรุ่ง ' + cnt('Question Mark'), 'var(--color-warn)'], ' (' + nm('Question Mark') + ') → กำลังโตเร็ว ควรลงทุนเพิ่ม เช่น เติม Stock เพิ่มกำลังขาย']);
    if (cnt('Dog')) li([['ต้องฟื้นฟู ' + cnt('Dog'), 'var(--color-bad)'], ' (' + nm('Dog') + ') → ยอดน้อยและหดตัว ควรหาสาเหตุ (Stock / พนักงาน / ทำเล) และทำแผนแก้ไข']); }
  if (A.lvl === 'emp' || A.lvl === 'shop') { const act = A.rows.filter((x) => x.cu > 0).length; li(['ผลงานเฉลี่ย: ', [act + ' ' + lvn], ' มียอดขาย เฉลี่ย ', [PC.mfmt(Math.round(cur / Math.max(1, act)))], ' ต่อ' + (A.lvl === 'emp' ? 'คน' : 'สาขา') + ' · ค่ากลาง ', [PC.mfmt(Math.round(d3.median(A.rows.filter((x) => x.cu > 0), (x) => x.c) || 0))]]); }
});
dash.onData(() => { const lv = dash.params().salevel || 'zone'; document.querySelectorAll('#wrap-sasim').forEach((n) => { n.hidden = lv === 'group'; }); document.querySelectorAll('#wrap-sasub').forEach((n) => { n.hidden = lv !== 'mat'; }); document.querySelectorAll('#f-saperiod').forEach((s) => { s.value = dash.params().saperiod || 'mtd'; }); document.querySelectorAll('#f-salevel').forEach((s) => { s.value = dash.params().salevel || 'zone'; }); document.querySelectorAll('#wrap-saweek').forEach((n) => { n.hidden = (dash.params().saperiod || 'mtd') !== 'week'; }); });
document.querySelectorAll('#f-saperiod').forEach((s) => s.addEventListener('change', () => dash.setParams({ saperiod: s.value })));
document.querySelectorAll('#f-salevel').forEach((s) => s.addEventListener('change', () => dash.setParams({ salevel: s.value })));


/* ---------- Staff tab: period ---------- */
dash.draw('f_stweek', (sel) => { const I = SA.period('week', dash.params().stweek); if (!I) return; const o = []; for (let w = I.cur.w; w >= 1; w--) { const [a, b] = SA.wRange(I.cur.y, w); o.push(new Option('Week ' + w + ' · ' + PC.day(a) + ' – ' + PC.day(b < I.today ? b : I.today), String(w))); } sel.replaceChildren(...o); sel.value = String(I.wk); sel.onchange = () => dash.setParams({ stweek: +sel.value }); });
const stInfo = () => SA.period(dash.params().stperiod || 'mtd', dash.params().stweek);
dash.draw('st_range', (el) => { const I = stInfo(); el.textContent = I ? I.label + ': ' + PC.day(I.from) + (I.to !== I.from ? ' – ' + PC.day(I.to) : '') + (I.plabel ? ' · เทียบกับ ' + I.plabel : '') : ''; });
dash.draw('st_label', (el) => { const I = stInfo(); el.textContent = I ? I.label : ''; });
const stAgg = () => { const r = PC.rows('enriched'), I = stInfo(); if (!r || !I) return null; const p = PC.P();
  const staff = new Map((PC.rows('staff') || []).map((x) => [String(x.emp), x])), shops = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
  const m = new Map(); let tot = 0;
  for (const x of r) { if (!(PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype) && (p.group === 'ALL' || x.group === p.group))) continue;
    const cur = x.date >= I.from && x.date <= I.to, prv = I.pf && x.date >= I.pf && x.date <= I.pt; if (!cur && !prv) continue;
    const k = String(x.emp); const a = m.get(k) || { emp: k, units: 0, net: 0, pu: 0, pn: 0, mc: new Set(), days: new Set(), shops: new Map() };
    if (cur) { a.units += x.units; a.net += x.net; if (x.units > 0) { a.mc.add(x.matcode); a.days.add(x.date); } a.shops.set(String(x.shop), (a.shops.get(String(x.shop)) || 0) + x.units); tot += PC.isNet() ? x.net : x.units; } else { a.pu += x.units; a.pn += x.net; }
    m.set(k, a); }
  const N = PC.isNet();
  return [...m.values()].filter((a) => a.units !== 0 || a.net !== 0).map((a) => { const e = staff.get(a.emp) || {}; const main = [...a.shops.entries()].sort((x, y) => y[1] - x[1])[0]; const shop = shops.get(String(main ? main[0] : e.shop)) || {};
    const c = N ? a.net : a.units, pv = N ? a.pn : a.pu;
    return { emp: a.emp, name: e.name || a.emp, shop: shop.name || (main ? main[0] : '-'), area: shop.area || '-', units: a.units, net: Math.round(a.net), share: tot ? c / tot : 0, asp: a.units > 0 ? Math.round(a.net / a.units) : null,
      matcodes: a.mc.size, days: a.days.size, prev: I.pf ? Math.round(pv) : null, growth: I.pf && pv > 0 ? c / pv - 1 : null }; }); };
dash.draw('tb_staff', (el) => { const I = stInfo(); const N = PC.isNet(); const r = stAgg(); const T = itTarget(); const hasT = T && !T.none;
  const mp = new Map((PC.rows('manpower') || []).map((m) => [String(m.emp), m]));
  const rows = r && r.sort((a, b) => (N ? b.net - a.net : b.units - a.units)).map((x, i) => { let tg = null; if (hasT) { tg = T.byEmp.get(String(x.emp)); if (tg == null) { const m = mp.get(String(x.emp)); if (m && POS(m.role)) tg = T.posAvg(m.shop, POS(m.role)); } } const v = N ? x.net : x.units;
    return { ...x, rank: i + 1, tg: tg == null ? null : Math.round(tg * (N ? 1 : 10)) / (N ? 1 : 10), ach: tg ? v / tg : null }; });
  PC.table(el, 'tb_staff', rows, { key: ['emp'], def: 'rank', dir: 1, q: 'staff', limit: 3000, cols: [
    { f: 'rank', label: '#', num: true, fmt: PC.nf }, { f: 'emp', label: 'รหัส' }, { f: 'name', label: 'ชื่อ' }, { f: 'shop', label: 'สาขาหลัก (' + ((I && I.cs) || '') + ')', wrap: true }, { f: 'area', label: 'Area' },
    ...(hasT ? [{ f: 'tg', label: 'Target ' + (N ? 'Net' : 'QTY') + ' ' + I.cs, num: true, fmt: (v) => (v == null ? '–' : N ? PC.nf(v) : d3.format(',.1f')(v)) }] : []),
    { f: 'units', label: 'QTY', num: true, fmt: PC.nf, bar: !N }, { f: 'net', label: 'Net Amount (บาท)', num: true, fmt: PC.nf, bar: N },
    ...(hasT ? [{ f: 'ach', label: '% Target', num: true, pill: (d) => (d.ach == null ? ['mute', '–'] : [d.ach >= 1 ? 'ok' : d.ach >= 0.9 ? 'warn' : 'bad', PC.pf(d.ach)]) }] : []), { f: 'share', label: '% สัดส่วน', num: true, fmt: PC.pf },
    ...(I && I.pf ? [{ f: 'prev', label: PC.mlabel() + ' ' + I.ps, num: true, fmt: PC.nf }, { f: 'growth', label: 'vs ' + I.ps, num: true, pill: (d) => (d.growth == null ? ['mute', 'ใหม่'] : [d.growth >= 0 ? 'ok' : d.growth > -0.1 ? 'warn' : 'bad', (d.growth > 0 ? '+' : d.growth < 0 ? '−' : '') + PC.pf(Math.abs(d.growth))]) }] : []),
    { f: 'asp', label: 'ราคาเฉลี่ย/ชิ้น', num: true, fmt: PC.nf }, { f: 'matcodes', label: 'จำนวน Matcode', num: true, fmt: PC.nf }, { f: 'days', label: 'วันที่มียอด', num: true, fmt: PC.nf } ] }); });
const TENG = [[30, '≤ 1 เดือน'], [90, '1–3 เดือน'], [180, '3–6 เดือน'], [365, '6–12 เดือน'], [1095, '1–3 ปี'], [Infinity, '3 ปีขึ้นไป']];
const TEN = (d) => (d == null ? 'ไม่ทราบ' : TENG.find(([x]) => d <= x)[1]);
const NS_REASON = { leave: ['ลา', 'mute'], newbie: ['เริ่มงานไม่ถึง 30 วัน', 'mute'], never: ['ยังไม่เคยขายปีนี้', 'bad'], lapsed: ['เคยขาย แต่ช่วงนี้ไม่มียอด', 'warn'] };
const POS = (r) => { r = String(r || ''); if (/^RR_(Multi|Sales)/.test(r)) return 'RR Multi'; if (/^ITF_Apple/.test(r)) return 'ITF Apple'; if (/^ITF/.test(r)) return 'ITF'; if (/^Ret_chpn/.test(r)) return 'Retention Champion'; return null; };
const POS_LIST = ['RR Multi', 'ITF', 'ITF Apple', 'Retention Champion'];
const PROLE = { all: ['ทั้งหมด (RR Multi + ITF + ITF Apple + Retention Champion)', (r) => !!POS(r)] };
const stRoster = () => { const mp = PC.rows('manpower'), r = PC.rows('enriched'), sh = PC.rows('shops'), I = stInfo(); if (!mp || !r || !sh || !I) return null; const p = PC.P(); const pr0 = String(dash.params().prole || 'all'); const rk = pr0.startsWith('r:') && POS_LIST.includes(pr0.slice(2)) ? pr0 : 'all'; const okRole0 = rk.startsWith('r:') ? (r) => POS(r) === rk.slice(2) : PROLE.all[1]; const af = 'ALL'; const okRole = (r) => okRole0(r) && (af === 'ALL' || (/_OS$/.test(r || '') ? 'OS' : 'WW') === af);
  const S = new Map(sh.map((x) => [String(x.shop), x])); const from60 = SA.add(I.to, -59);
  const inGeo = (shop) => { const s = S.get(String(shop)); return s && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(shop) === p.shop); };
  const ros0 = mp.filter((m) => { const s = S.get(String(m.shop)); return s && +s.stype_order < 90 && okRole(m.role); }); const ros = ros0.filter((m) => !m.leave); const onLeave = ros0.length - ros.length;
  const A = new Map(); const soldAny = new Set();
  for (const x of r) { if (p.group !== 'ALL' && x.group !== p.group) continue; const k = String(x.emp); if (x.date > I.to) continue;
    const a = A.get(k) || { units: 0, net: 0, last: '', u60: 0, n60: 0 }; if (x.date >= I.from && x.units) { a.units += x.units; a.net += x.net; } if (x.units > 0 && x.date > a.last) a.last = x.date; if (x.date >= from60) { a.u60 += x.units; a.n60 += x.net; } A.set(k, a);
    if (x.date >= I.from && x.units > 0 && PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype)) soldAny.add(k); }
  const asof = (mp[0] && mp[0].asof) || ''; const allIds = new Set(mp.map((m) => String(m.emp)));
  const all = ros.map((m) => { const k = String(m.emp), a = A.get(k) || { units: 0, net: 0, last: '', u60: 0, n60: 0 }, s = S.get(String(m.shop)); const sold = a.units > 0;
    const newbie = m.doj && m.doj > SA.add(I.to, -30); const tdays = m.doj ? SA.diff(m.doj, I.to) : null; const reason = sold ? null : m.leave ? 'leave' : newbie ? 'newbie' : !a.last ? 'never' : 'lapsed';
    return { emp: k, name: m.name, role: POS(m.role), role0: m.role, aff: /_OS$/.test(m.role || '') ? 'OS' : 'WW', company: m.company, shop: String(m.shop), shop_name: String(s.name || m.shop_name || m.shop).replace(/^True (Shop|shop|Move Shop) /, ''), area: s.area, zone: PCzone(s.area) || '-', leave: m.leave || '', doj: m.doj || '', sold, reason,
      units: a.units, net: Math.round(a.net), last: a.last || '', idle: a.last ? SA.diff(a.last, I.to) : null, u60: a.u60, n60: Math.round(a.n60), geo: inGeo(m.shop), tdays, tgrp: TEN(tdays) }; });
  const rows = all.filter((x) => x.geo); const ex = [...soldAny].filter((k) => !allIds.has(k)); const extraOld = ex.filter((k) => asof && ((A.get(k) || {}).last || '') < asof).length;
  return { onLeave, all, rows, none: rows.filter((x) => !x.sold), sold: rows.filter((x) => x.sold).length, extra: ex.length, extraOld, asof, rk }; };
dash.draw('st_sum', (el) => { const r = stAgg(), R = stRoster(); if (!r) { el.textContent = ''; return; } const act = r.filter((x) => x.units > 0); const N = PC.isNet(); const tot = d3.sum(act, (x) => (N ? x.net : x.units));
  el.textContent = 'พนักงานที่มียอด ' + PC.nf(act.length) + ' คน' + (R ? ' · No Sale ' + PC.nf(R.none.length) + ' คน จากพนักงาน ' + (R.rk.startsWith('r:') ? R.rk.slice(2) : PROLE[R.rk][0]) + ' ' + PC.nf(R.rows.length) + ' คน (Manpower ' + (R.asof ? PC.day(R.asof) : '') + ' · ดูการ์ด Staff Productivity ด้านล่าง)' : '') + ' · ยอดรวม ' + PC.mfmt(Math.round(tot)) + ' · เฉลี่ยต่อคนที่มียอด ' + PC.mfmt(Math.round(tot / Math.max(1, act.length))) + ' · ค่ากลาง ' + PC.mfmt(Math.round(d3.median(act, (x) => (N ? x.net : x.units)) || 0)); });
dash.draw('ns_label', (el) => { const I = stInfo(); el.textContent = I ? I.label : ''; });
dash.draw('f_nst', (sel) => { sel.replaceChildren(new Option('ทุกอายุงาน', 'all'), ...TENG.map(([, l]) => new Option(l, l))); sel.value = dash.params().nst || 'all'; sel.onchange = () => dash.setParams({ nst: sel.value }); });
dash.draw('f_nsr', (sel) => { sel.replaceChildren(new Option('ทุกสาเหตุ', 'all'), ...Object.entries(NS_REASON).filter(([k]) => k !== 'leave').map(([k, v]) => new Option(v[0], k))); sel.value = dash.params().nsr || 'all'; sel.onchange = () => dash.setParams({ nsr: sel.value }); });
dash.draw('f_prole', (sel) => { const mp = PC.rows('manpower') || []; const c = new Map(); for (const m of mp) { const k = POS(m.role); if (!k) continue; const a = c.get(k) || { ww: 0, os: 0 }; if (/_OS$/.test(m.role)) a.os++; else a.ww++; c.set(k, a); }
  sel.replaceChildren(new Option(PROLE.all[0], 'all'), ...POS_LIST.map((k) => { const a = c.get(k) || { ww: 0, os: 0 }; return new Option(k + ' (' + PC.nf(a.ww + a.os) + ' คน)', 'r:' + k); }));
  const v = String(dash.params().prole || 'all'); sel.value = v === 'all' || POS_LIST.includes(v.slice(2)) ? v : 'all'; sel.onchange = () => dash.setParams({ prole: sel.value }); });
dash.draw('f_paff', (sel) => { sel.replaceChildren(new Option('ทั้งหมด (WW + OS)', 'ALL'), new Option('WW', 'WW'), new Option('OS (Outsource)', 'OS')); sel.value = dash.params().paff || 'ALL'; sel.onchange = () => dash.setParams({ paff: sel.value }); });
const PV = (x) => (PC.isNet() ? x.net : x.units);
const prAgg = (rows) => { const t = rows.length, s = rows.filter((x) => x.sold).length, tot = d3.sum(rows, PV); return { t, s, n: t - s, nr: t ? (t - s) / t : 0, tot, ph: t ? tot / t : 0, pa: s ? tot / s : 0 }; };
const prData0 = () => { const R = stRoster(); if (!R) return null; return { R, base: prAgg(R.all), scope: prAgg(R.rows) }; };
dash.draw('pr_tiles', (el) => { el.replaceChildren(); const D = prData0(); if (!D) return; const N = PC.isNet(); const F = (v) => (N ? '฿' + PC.nf(Math.round(v)) : d3.format(',.1f')(v) + ' ชิ้น'); const c = (k) => D.R.none.filter((x) => x.reason === k).length;
  const tile = (l, v, sub, color) => { const d = document.createElement('div'); d.className = 'pc-tile'; const a = document.createElement('span'); a.className = 'pc-tile-l'; a.textContent = l; const b = document.createElement('span'); b.className = 'pc-big'; b.textContent = v; if (color) b.style.color = color; const s = document.createElement('span'); s.className = 'pc-sub'; s.textContent = sub; d.append(a, b, s); el.append(d); };
  tile('ค่าเฉลี่ย Retail (All Area) ต่อคน', F(D.base.ph), PC.nf(D.base.t) + ' คน · มียอด ' + PC.pf(D.base.s / Math.max(1, D.base.t)) + ' · ต่อคนที่มียอด ' + F(D.base.pa));
  const ix = D.base.ph ? D.scope.ph / D.base.ph : null; tile('ตาม Filter ที่เลือก ต่อคน', F(D.scope.ph), (ix == null ? '' : 'Index ' + Math.round(ix * 100) + ' (Retail = 100) · ') + PC.nf(D.scope.t) + ' คน', ix == null ? '' : rkCol(ix));
  tile('No Sale', PC.nf(D.scope.n) + ' คน', PC.pf(D.scope.nr) + ' ของพนักงาน · Retail ' + PC.pf(D.base.nr), 'var(--color-bad)');
  tile('No Sale ที่ต้องติดตาม', PC.nf(c('lapsed') + c('never')) + ' คน', 'เคยขายแต่ช่วงนี้ไม่มียอด ' + PC.nf(c('lapsed')) + ' · ยังไม่เคยขายปีนี้ ' + PC.nf(c('never')) + ' · เริ่มงานไม่ถึง 30 วัน ' + PC.nf(c('newbie')) + (D.R.onLeave ? ' · ไม่นับพนักงานที่ลา ' + PC.nf(D.R.onLeave) + ' คน' : '')); });
dash.draw('f_pcmp', (sel) => { sel.replaceChildren(...Object.entries(PCMPS).map(([k, v]) => new Option(PCMPL(v), k))); sel.value = PCMPS[dash.params().pcmp] ? dash.params().pcmp : 'retail'; sel.onchange = () => dash.setParams({ pcmp: sel.value }); });
dash.draw('pr_legend', (el) => { el.replaceChildren(); const s = document.createElement('span'); s.textContent = 'เทียบค่าเฉลี่ย' + PCMP()[1] + ' ของตำแหน่งเดียวกัน · AVERAGE = ห่างไม่เกิน ±5% · สีเข้มขึ้นตามระยะห่าง:'; el.append(s);
  for (const [c, l] of [['d3', 'BELOW > 50%'], ['d2', 'BELOW 25–50%'], ['d1', 'BELOW 5–25%'], ['a0', 'AVERAGE ±5%'], ['u1', 'ABOVE 5–25%'], ['u2', 'ABOVE 25–50%'], ['u3', 'ABOVE 50–100%'], ['u4', 'ABOVE > 100%']]) { const x = document.createElement('span'); x.className = 'pill tn aba ' + c; x.textContent = l; el.append(x); } });
dash.draw('pr_note', (el) => { const D = prStaff(); if (!D) { el.textContent = ''; return; } const n = D.rows.length;
  if (PCMP()[0] === 'tg') { if (!D.T || D.T.none) { el.textContent = 'ยังไม่มีไฟล์ Target รายบุคคลของช่วงเวลานี้ (มี Target ของ ' + [...new Set((PC.rows('ind_targets') || []).map((x) => x.month))].map((m) => PC.mon(m)).join(', ') + ') · เลือกช่วง MTD / Week / วันนี้ ของเดือนที่มี Target'; return; }
    const w = D.rows.filter((x) => x.tg != null); const hit = w.filter((x) => x.pdt >= x.tg).length; const fb = w.filter((x) => x.tgsrc === 'ตามตำแหน่งในสาขา').length;
    el.textContent = PC.nf(n) + ' คน · ทำได้ตาม Target ส่วนบุคคล ' + PC.nf(hit) + ' คน (' + PC.pf(hit / Math.max(1, w.length)) + ') · Target ช่วงนี้ = Target เดือน ÷ วันในเดือน × วันในช่วงที่เลือก · ไม่มีชื่อในไฟล์ Target ใช้ค่าเฉลี่ยตำแหน่งเดียวกันในสาขา ' + PC.nf(fb) + ' คน' + (n - w.length ? ' · ไม่มี Target ' + PC.nf(n - w.length) + ' คน' : ''); return; }
  const ck = { aS: 'vShop', aA: 'vArea', aZ: 'vZone', aR: 'vRetail' }[PCMP()[0]]; const up = D.rows.filter((x) => x[ck] != null && x[ck] >= 1).length;
  const cnt = (f) => D.rows.filter((x) => x[ck] != null && f(x[ck] - 1)).length; const ab = cnt((v) => v > 0.05), av = cnt((v) => Math.abs(v) <= 0.05), be = cnt((v) => v < -0.05);
  el.textContent = PC.nf(n) + ' คน · เทียบ' + PCMPL(PCMP()) + ': ABOVE ' + PC.nf(ab) + ' · AVERAGE ' + PC.nf(av) + ' · BELOW ' + PC.nf(be) + ' คน · ค่าเฉลี่ย = ยอดรวม ÷ จำนวนพนักงานตำแหน่งเดียวกันในระดับนั้น (รวมคนที่ไม่มียอด) · คลิกหัวคอลัมน์เพื่อเรียง'; });
const itTarget = () => { const it = PC.rows('ind_targets'), I = stInfo(); if (!it || !I) return null; const N = PC.isNet();
  const months = []; for (let d = I.from.slice(0, 7); d <= I.to.slice(0, 7);) { months.push(d); const y = +d.slice(0, 4), m = +d.slice(5, 7); d = m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); }
  const have = new Set(it.map((x) => x.month)); if (!months.every((m) => have.has(m))) return { none: true, months };
  const frac = new Map(months.map((m) => { const dim = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); const a = I.from > m + '-01' ? I.from : m + '-01', b = I.to < m + '-' + dim ? I.to : m + '-' + dim; return [m, (SA.diff(a, b) + 1) / dim]; }));
  const byEmp = new Map(), pos = new Map();
  for (const x of it) { const f = frac.get(x.month); if (f == null) continue; const v = +(N ? x.pn : x.pu) || 0; byEmp.set(String(x.emp), (byEmp.get(String(x.emp)) || 0) + v * f);
    if (x.pos) { const k = x.month + '|' + String(x.shop) + '|' + x.pos; const a = pos.get(k) || [0, 0]; a[0] += v; a[1]++; pos.set(k, a); } }
  const posAvg = (shop, p) => { let s = 0, ok = false; for (const [m, f] of frac) { const a = pos.get(m + '|' + String(shop) + '|' + p); if (a && a[1]) { s += (a[0] / a[1]) * f; ok = true; } } return ok ? s : null; };
  return { byEmp, posAvg, months }; };
const prStaff = () => { const R = stRoster(); if (!R) return null; const T = itTarget(); const acc = new Map(); const add = (k, v) => { const a = acc.get(k) || [0, 0]; a[0] += v; a[1]++; acc.set(k, a); };
  for (const x of R.all) { const v = PV(x); add('R|' + x.role, v); add('Z|' + x.role + '|' + x.zone, v); add('A|' + x.role + '|' + x.area, v); add('S|' + x.role + '|' + x.shop, v); }
  const avg = (k) => { const a = acc.get(k); return a && a[1] ? a[0] / a[1] : null; }; const rt = (v, a) => (a ? v / a : null);
  const q = (PC.queries.prstaff || '').trim().toLowerCase();
  let rows = R.rows.map((x) => { const v = PV(x), aR = avg('R|' + x.role), aZ = avg('Z|' + x.role + '|' + x.zone), aA = avg('A|' + x.role + '|' + x.area), aS = avg('S|' + x.role + '|' + x.shop);
    const te = T && !T.none ? T.byEmp.get(x.emp) : undefined; const tp = T && !T.none && te == null ? T.posAvg(x.shop, x.role) : null; const tg = te != null ? te : tp;
    return { ...x, pdt: v, aR, aZ, aA, aS, tg, tgsrc: te != null ? 'ตามชื่อ' : tp != null ? 'ตามตำแหน่งในสาขา' : '', vRetail: rt(v, aR), vZone: rt(v, aZ), vArea: rt(v, aA), vShop: rt(v, aS), vTarget: rt(v, tg), nS: (acc.get('S|' + x.role + '|' + x.shop) || [0, 0])[1] }; });
  if (q) rows = rows.filter((x) => [x.emp, x.name, x.shop_name, x.area, x.role].some((v) => String(v ?? '').toLowerCase().includes(q)));
  return { R, rows, T }; };
const HXB = [[0.5, 'h-3'], [0.75, 'h-2'], [0.95, 'h-1'], [1.05, 'h0'], [1.25, 'h1'], [1.75, 'h2'], [Infinity, 'h3']];
const PCMPS = { retail: ['aR', ' Retail'], zone: ['aZ', ' Region'], area: ['aA', ' Area'], shop: ['aS', 'สาขา'] };
const PCMP = () => PCMPS[dash.params().pcmp] || PCMPS.retail;
const CMPK = () => ({ aS: 'vShop', aA: 'vArea', aZ: 'vZone', aR: 'vRetail' })[PCMP()[0]];
const ABA = (r) => { if (r == null) return ['tn t0', '–']; const p = r - 1; if (Math.abs(p) <= 0.05) return ['tn aba a0', 'AVERAGE']; const lv = Math.abs(p) <= 0.25 ? 1 : Math.abs(p) <= 0.5 ? 2 : Math.abs(p) <= 1 ? 3 : 4; return p > 0 ? ['tn aba u' + lv, 'ABOVE'] : ['tn aba d' + Math.min(lv, 3), 'BELOW']; };
const PCMPL = (v) => (v[0] === 'tg' ? 'Target ส่วนบุคคล' : 'ค่าเฉลี่ย' + v[1]);
const hx = (k, fm, bk) => (d) => { const v = d[k], b = d[bk || 'aR']; if (v == null || !b) return ['tn t0', fm(v)]; const r = v / b; return ['tn ' + HXB.find(([x]) => r < x)[1], fm(v)]; };
const tone = (rk, ak, fm) => (d) => { const r = d[rk]; return [r == null ? 'tn t0' : r >= 1.2 ? 'tn t4' : r >= 1 ? 'tn t3' : r >= 0.9 ? 'tn t2' : 'tn t1', fm(d[ak])]; };
const vsPill = (k) => (d) => { const r = d[k]; if (r == null) return ['mute', '–']; const p = r - 1; return [r >= 1 ? 'ok' : r >= 0.9 ? 'warn' : 'bad', (p > 0 ? '+' : p < 0 ? '−' : '') + Math.round(Math.abs(p) * 100) + '%']; };
dash.draw('tb_prod', (el) => { const D = prStaff(); const N = PC.isNet(); const fm = (v) => (v == null ? '–' : N ? PC.nf(Math.round(v)) : d3.format(',.1f')(v));
  PC.table(el, 'tb_prod', D && D.rows, { key: ['emp'], def: 'pdt', limit: 3000, cols: [
    { f: 'name', label: 'ชื่อ', wrap: true }, { f: 'emp', label: 'รหัส' }, { f: 'role', label: 'ตำแหน่ง' }, { f: 'shop_name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' },
    ...(D && D.T && !D.T.none ? [{ f: 'tg', label: 'Target ส่วนบุคคล', num: true, fmt: fm }] : []), { f: 'pdt', label: 'PDT ส่วนบุคคล', num: true, fmt: fm },
    ...(D && D.T && !D.T.none ? [{ f: 'vTarget', label: '% Achievement', num: true, pill: (d) => (d.vTarget == null ? ['tn t0', '–'] : ['tn ' + HXB.find(([x]) => d.vTarget < x)[1], PC.pf(d.vTarget)]) }] : []),
    { f: CMPK(), label: 'เทียบค่าเฉลี่ย' + PCMP()[1], num: true, pill: (d) => ABA(d[CMPK()]) } ] }); });
if (!window.PC_PR_BOUND) { window.PC_PR_BOUND = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#pr-csv'); if (!b) return; const D = prStaff(); if (!D) return; const I = stInfo(); const N = PC.isNet();
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; const r2 = (v) => (v == null ? '' : Math.round(v * 100) / 100); const pc = (v) => (v == null ? '' : Math.round((v - 1) * 1000) / 10);
    const head = ['รหัส', 'ชื่อ', 'ตำแหน่ง', 'สาขา', 'Area', 'Region', 'PDT ' + (N ? 'Net' : 'QTY'), 'เฉลี่ยสาขา', 'vs สาขา %', 'เฉลี่ย Area', 'vs Area %', 'เฉลี่ย Region', 'vs Region %', 'เฉลี่ย Retail', 'vs Retail %', 'Target ส่วนบุคคล', '% Target', 'ที่มา Target'];
    const lines = [head.join(',')].concat(D.rows.slice().sort((a, b) => b.pdt - a.pdt).map((d) => ['="' + d.emp + '"', esc(d.name), d.role, esc(d.shop_name), esc(d.area), d.zone, r2(d.pdt), r2(d.aS), pc(d.vShop), r2(d.aA), pc(d.vArea), r2(d.aZ), pc(d.vZone), r2(d.aR), pc(d.vRetail), r2(d.tg), d.vTarget == null ? '' : Math.round(d.vTarget * 1000) / 10, d.tgsrc].join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'Staff_PDT_' + (N ? 'Net_' : 'QTY_') + (I ? I.cs + '_' + I.to : '') + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }
const nsList = () => { const R = stRoster(); if (!R) return null; const f = dash.params().nsr || 'all'; let r = f === 'all' ? R.none : R.none.filter((x) => x.reason === f); const tn = dash.params().nst || 'all'; if (tn !== 'all') r = r.filter((x) => x.tgrp === tn); const q = (PC.queries.nosale || '').trim().toLowerCase();
  if (q) r = r.filter((x) => [x.emp, x.name, x.shop_name, x.area, x.role, x.company].some((v) => String(v ?? '').toLowerCase().includes(q))); return r; };
const NS_COLS = [{ f: 'reason', label: 'สาเหตุ', pill: (d) => [NS_REASON[d.reason][1], NS_REASON[d.reason][0] + (d.reason === 'leave' && d.leave ? ' · ' + d.leave.replace(/\s*\(.*\)/, '') : '')] }, { f: 'emp', label: 'รหัส' }, { f: 'name', label: 'ชื่อ' }, { f: 'role', label: 'ตำแหน่ง' },
  { f: 'shop_name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'tdays', label: 'อายุงาน', num: true, fmt: (v) => TEN(v) }, { f: 'doj', label: 'เริ่มงาน', fmt: (v) => (v ? PC.day(v) : '') }, { f: 'last', label: 'ขายล่าสุด (ปีนี้)', fmt: (v) => (v ? PC.day(v) : 'ไม่เคย') }, { f: 'idle', label: 'ไม่มียอดมาแล้ว (วัน)', num: true, fmt: PC.nf },
  { f: 'u60', label: 'QTY 60 วัน', num: true, fmt: PC.nf }, { f: 'n60', label: 'Net 60 วัน', num: true, fmt: PC.nf }];
dash.draw('ns_list_sum', (el) => { const r = nsList(); if (!r) { el.textContent = ''; return; } const g = d3.rollup(r, (v) => v.length, (x) => x.tgrp); el.textContent = PC.nf(r.length) + ' คน · ตามอายุงาน: ' + [...TENG.map(([, l]) => l), 'ไม่ทราบ'].filter((l) => g.get(l)).map((l) => l + ' ' + g.get(l)).join(' · ') + ' · เรียงจากคนที่เคยขายได้มากใน 60 วัน (ช่วงนี้หายไป) ก่อน'; });
dash.draw('tb_ns', (el) => PC.table(el, 'tb_ns', nsList(), { key: ['emp'], def: 'n60', limit: 3000, cols: NS_COLS }));
if (!window.PC_NS_BOUND) { window.PC_NS_BOUND = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#ns-csv'); if (!b) return; const r = nsList() || []; const I = stInfo();
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['สาเหตุ', 'รหัส', 'ชื่อ', 'ตำแหน่ง', 'รหัสสาขา', 'สาขา', 'Area', 'อายุงาน', 'เริ่มงาน', 'ขายล่าสุด (ปีนี้)', 'ไม่มียอดมาแล้ว (วัน)', 'QTY 60 วัน', 'Net 60 วัน'];
    const lines = [head.join(',')].concat(r.map((d) => [NS_REASON[d.reason][0], '="' + d.emp + '"', d.name, d.role, '="' + d.shop + '"', d.shop_name, d.area, d.tgrp, d.doj, d.last, d.idle, d.u60, d.n60].map((v, i) => (i === 1 || i === 4 ? v : esc(v))).join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'No_Sale_' + (I ? I.cs + '_' + I.to : '') + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }
dash.onData(() => { document.querySelectorAll('#f-stperiod').forEach((s) => { s.value = dash.params().stperiod || 'mtd'; }); document.querySelectorAll('#wrap-stweek').forEach((n) => { n.hidden = (dash.params().stperiod || 'mtd') !== 'week'; }); });
document.querySelectorAll('#f-stperiod').forEach((s) => s.addEventListener('change', () => dash.setParams({ stperiod: s.value })));

/* ---------- Shops tab: period ---------- */
dash.draw('f_shweek', (sel) => { const I = SA.period('week', dash.params().shweek); if (!I) return; const o = []; for (let w = I.cur.w; w >= 1; w--) { const [a, b] = SA.wRange(I.cur.y, w); o.push(new Option('Week ' + w + ' · ' + PC.day(a) + ' – ' + PC.day(b < I.today ? b : I.today), String(w))); } sel.replaceChildren(...o); sel.value = String(I.wk); sel.onchange = () => dash.setParams({ shweek: +sel.value }); });
const shInfo = () => SA.period(dash.params().shperiod || 'mtd', dash.params().shweek);
dash.draw('sh_range', (el) => { const I = shInfo(); el.textContent = I ? I.label + ': ' + PC.day(I.from) + (I.to !== I.from ? ' – ' + PC.day(I.to) : '') + (I.plabel ? ' · เทียบกับ ' + I.plabel : '') : ''; });
for (const n of ['sh_label', 'sh_label2']) dash.draw(n, (el) => { const I = shInfo(); el.textContent = I ? I.label : ''; });
const shAgg = () => { const r = PC.rows('enriched'), I = shInfo(), shops = PC.rows('shops'), tg = PC.rows('targets'), st = PC.rows('stock_by_shop'); if (!r || !I || !shops) return null; const p = PC.P(), N = PC.isNet();
  const S = new Map(shops.map((x) => [String(x.shop), x])); const m = new Map();
  const g = (k) => { if (!m.has(k)) { const s = S.get(k) || {}; m.set(k, { shop: k, name: s.name || k, area: s.area || '-', zone: PCzone(s.area) || '-', type: s.stype || '-', units: 0, net: 0, pu: 0, pn: 0, emps: new Set(), tu: 0, tn: 0, stock: 0, aged: 0 }); } return m.get(k); };
  for (const x of r) { if (!(PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype) && (p.group === 'ALL' || x.group === p.group))) continue; const cur = x.date >= I.from && x.date <= I.to, prv = I.pf && x.date >= I.pf && x.date <= I.pt; if (!cur && !prv) continue;
    const a = g(String(x.shop)); if (cur) { a.units += x.units; a.net += x.net; if (x.units > 0) a.emps.add(x.emp); } else { a.pu += x.units; a.pn += x.net; } }
  if (tg && p.group === 'ALL') { const dim = (ds) => new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7), 0)).getUTCDate(); const tm = new Map(); for (const t of tg) tm.set(t.month + '|' + String(t.shop), t);
    const days = []; for (let d = I.from; d <= I.to; d = SA.add(d, 1)) days.push(d);
    for (const s of shops) { const k = String(s.shop); if (+s.stype_order >= 90 || !PCin(s.area, p.area) || (p.stype !== 'ALL' && s.stype !== p.stype) || (p.shop !== 'ALL' && k !== p.shop)) continue; let tu = 0, tn = 0;
      for (const d of days) { const t = tm.get(d.slice(0, 7) + '|' + k); if (t) { tu += (+t.target_units || 0) / dim(d); tn += (+t.target_net || 0) / dim(d); } } if (tu || tn) { const a = g(k); a.tu = tu; a.tn = tn; } } }
  if (st) for (const s of st) { const k = String(s.shop); if (!m.has(k)) continue; const a = m.get(k); a.stock += +s.qty || 0; a.aged += (+s.a271_365 || 0) + (+s.a365p || 0); }
  if (p.shop !== 'ALL') for (const k of [...m.keys()]) if (k !== p.shop) m.delete(k);
  return [...m.values()].map((a) => { const c = N ? a.net : a.units, pv = N ? a.pn : a.pu, t = N ? a.tn : a.tu;
    return { ...a, net: Math.round(a.net), pn: Math.round(a.pn), staff: a.emps.size, c, pv, target: t ? Math.round(t * (N ? 1 : 10)) / (N ? 1 : 10) : null, ach: t ? c / t : null, growth: I.pf && pv > 0 ? c / pv - 1 : null, asp: a.units > 0 ? Math.round(a.net / a.units) : null }; })
    .filter((a) => a.units !== 0 || a.net !== 0 || a.target || a.stock); };
const shPill = (v) => (v == null ? ['mute', '–'] : [v >= 1 ? 'ok' : v >= 0.9 ? 'warn' : 'bad', PC.pf(v)]);
const shGrow = (d) => (d.growth == null ? ['mute', d.pv ? '–' : 'ใหม่'] : [d.growth >= 0 ? 'ok' : d.growth > -0.1 ? 'warn' : 'bad', (d.growth > 0 ? '+' : d.growth < 0 ? '−' : '') + PC.pf(Math.abs(d.growth))]);
const shCols = (I, N) => [{ f: 'target', label: 'Target ' + ((I && I.cs) || ''), num: true, fmt: PC.nf }, { f: 'c', label: PC.mlabel() + ' ' + ((I && I.cs) || ''), num: true, fmt: (v) => PC.nf(Math.round(v)), bar: true }, { f: 'ach', label: '% Target', num: true, pill: (d) => shPill(d.ach) },
  ...(I && I.pf ? [{ f: 'pv', label: PC.mlabel() + ' ' + I.ps, num: true, fmt: (v) => PC.nf(Math.round(v)) }, { f: 'growth', label: 'vs ' + I.ps, num: true, pill: shGrow }] : [])];
dash.draw('tb_region', (el) => { const r = shAgg(), I = shInfo(), N = PC.isNet(); let rows = null;
  if (r) { const m = new Map(); for (const x of r) { const a = m.get(x.area) || { area: x.area, zone: x.zone, shops: 0, sold: 0, units: 0, net: 0, c: 0, pv: 0, t: 0 }; a.shops++; if (x.units > 0) a.sold++; a.units += x.units; a.net += x.net; a.c += x.c; a.pv += x.pv; a.t += x.target || 0; m.set(x.area, a); }
    rows = [...m.values()].map((a) => ({ ...a, target: a.t ? Math.round(a.t) : null, ach: a.t ? a.c / a.t : null, growth: I && I.pf && a.pv > 0 ? a.c / a.pv - 1 : null })); }
  PC.table(el, 'tb_region', rows, { key: ['area'], def: 'c', cols: [{ f: 'area', label: 'Area' }, { f: 'zone', label: 'Region' }, { f: 'sold', label: 'สาขาที่มียอด', num: true, fmt: PC.nf }, ...shCols(I, N),
    { f: N ? 'units' : 'net', label: (N ? 'QTY ' : 'Net Amount ') + ((I && I.cs) || ''), num: true, fmt: PC.nf }] }); });
// ---- Performance ราย Matcode (Tab สาขา): ทุกสาขาตามตัวกรอง หรือเลือกสาขาเดียว
let shMatShop = 'ALL';
dash.draw('sh_label4', (el) => { const I = shInfo(); el.textContent = I ? I.label : ''; });
dash.draw('f_shmat', (el) => { const p = PC.P(), shops = (PC.rows('shops') || []).filter((s) => PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype)).sort((a, b) => String(a.name).localeCompare(String(b.name)));
  if (p.shop !== 'ALL') shMatShop = String(p.shop); if (shMatShop !== 'ALL' && !shops.some((s) => String(s.shop) === shMatShop)) shMatShop = 'ALL';
  el.innerHTML = '<option value="ALL">ทุกสาขา (ตามตัวกรอง) · ' + shops.length + ' สาขา</option>' + shops.map((s) => '<option value="' + s.shop + '">' + String(s.name).replace(/[<&]/g, '') + ' · ' + s.shop + '</option>').join('');
  el.value = shMatShop; el.onchange = () => { shMatShop = el.value; dash.draw('tb_sh_mat'); dash.draw('sh_mat_sum'); }; });
const shMat = (byShop) => { const r = PC.rows('enriched'), I = shInfo(); if (!r || !I) return null; const p = PC.P(), N = PC.isNet(), sel = shMatShop;
  const mc = new Map((PC.rows('matcodes') || []).map((x) => [String(x.matcode), x])); const m = new Map(); const shops = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
  const ok = (x) => PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype) && (p.group === 'ALL' || x.group === p.group) && (sel === 'ALL' || String(x.shop) === sel);
  const g = (k, x) => { if (!m.has(k)) { const c = mc.get(String(x.matcode)) || {}; m.set(k, { matcode: String(x.matcode), shop: String(x.shop), shopname: (shops.get(String(x.shop)) || {}).name || x.shop, area: x.area, name: c.name || x.matcode, group: c.group || x.group || '', sub: c.subgroup || x.simtype || '', price: c.price || 0, units: 0, net: 0, pu: 0, pn: 0, sh: new Set(), stock: 0 }); } return m.get(k); };
  for (const x of r) { if (!ok(x)) continue; const cur = x.date >= I.from && x.date <= I.to, prv = I.pf && x.date >= I.pf && x.date <= I.pt; if (!cur && !prv) continue;
    const a = g(byShop ? x.shop + '|' + x.matcode : String(x.matcode), x); if (cur) { a.units += x.units; a.net += x.net; if (x.units > 0) a.sh.add(String(x.shop)); } else { a.pu += x.units; a.pn += x.net; } }
  for (const s of PC.rows('stock_by_shop') || []) { const S = shops.get(String(s.shop)); if (!S || !PCin(S.area, p.area) || (p.stype !== 'ALL' && S.stype !== p.stype) || (sel !== 'ALL' && String(s.shop) !== sel)) continue;
    const k = byShop ? s.shop + '|' + s.matcode : String(s.matcode); const a = m.get(k); if (a) a.stock += +s.qty || 0; }
  const out = [...m.values()].filter((a) => a.units || a.pu); const tot = d3.sum(out, (a) => (N ? a.net : a.units)) || 1;
  return out.map((a) => { const c = N ? a.net : a.units, pv = N ? a.pn : a.pu; return { ...a, shops: a.sh.size, share: c / tot, growth: pv > 0 ? c / pv - 1 : null }; }); };
dash.draw('sh_mat_sum', (el) => { const r = shMat(false), I = shInfo(); if (!r || !I) { el.textContent = ''; return; } const N = PC.isNet(), S = (f) => d3.sum(r, f), c = S((a) => (N ? a.net : a.units)), pv = S((a) => (N ? a.pn : a.pu));
  const up = r.filter((a) => a.growth != null && a.growth > 0).length, dn = r.filter((a) => a.growth != null && a.growth < 0).length;
  el.textContent = (shMatShop === 'ALL' ? 'ทุกสาขาตามตัวกรอง' : ((PC.rows('shops') || []).find((s) => String(s.shop) === shMatShop) || {}).name || shMatShop) + ' · ' + r.filter((a) => a.units).length + ' Matcode ที่ขายได้ · ' + (N ? 'Net ' : 'QTY ') + PC.nf(c) + (I.plabel && pv ? ' · เทียบ ' + I.plabel + ' ' + (c >= pv ? '+' : '') + Math.round((c / pv - 1) * 100) + '%' : '') + ' · โต ' + up + ' / ลด ' + dn + ' Matcode'; });
dash.draw('tb_sh_mat', (el) => { const r = shMat(false), I = shInfo(), N = PC.isNet(); if (!r) { el.innerHTML = ''; return; } const pl = I && I.pd === 'mtd' ? 'LMTD' : I && I.pd === 'week' ? 'W-1' : 'Same Day LW';
  PC.table(el, 'tb_sh_mat', r, { key: ['matcode'], def: N ? 'net' : 'units', limit: 300, q: 'shmat', last: (d) => !(d.units > 0), cols: [
    { f: 'matcode', label: 'Matcode' }, { f: 'name', label: 'ชื่อซิม', wrap: true }, { f: 'sub', label: 'ประเภทซิม' }, { f: 'price', label: 'ราคา', num: true, fmt: PC.nf },
    { f: 'units', label: 'QTY', num: true, fmt: PC.nf, bar: !N }, { f: 'net', label: 'Net Amount', num: true, fmt: PC.nf, bar: N },
    { f: N ? 'pn' : 'pu', label: pl + (N ? ' Net' : ' QTY'), num: true, fmt: PC.nf },
    { f: 'growth', label: I && I.pd === 'mtd' ? '%MoM' : I && I.pd === 'week' ? '%WoW' : '%vs LW', num: true, pill: (d) => (d.growth == null ? ['mute', (N ? d.net : d.units) > 0 ? 'ใหม่' : '–'] : [d.growth >= 0 ? 'ok' : 'bad', (d.growth > 0 ? '+' : '') + Math.round(d.growth * 100) + '%']) },
    { f: 'share', label: '% สัดส่วน', num: true, fmt: (v) => (v * 100).toFixed(1) + '%' },
    ...(shMatShop === 'ALL' ? [{ f: 'shops', label: 'สาขาที่ขายได้', num: true, fmt: PC.nf }] : []),
    { f: 'stock', label: 'Stock ตอนนี้', num: true, fmt: PC.nf }] }); });
if (!window.PC_SHMAT_BOUND) { window.PC_SHMAT_BOUND = true;
  document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('#shmat-csv'))) return; const I = shInfo(); if (!I) return; const all = shMatShop === 'ALL', r = shMat(all); if (!r) return;
    const H = (all ? ['Shop Code', 'สาขา', 'Area'] : []).concat(['Matcode', 'ชื่อซิม', 'ประเภทซิม', 'ราคา', 'QTY ' + I.label, 'Net Amount ' + I.label, 'QTY ' + (I.plabel || 'ช่วงก่อน'), 'Net ' + (I.plabel || 'ช่วงก่อน'), '%Growth QTY', '%Growth Net', 'Stock ตอนนี้']);
    const pc = (c, p) => (p > 0 ? Math.round((c / p - 1) * 100) + '%' : c > 0 ? 'ใหม่' : '');
    const L = [H].concat(r.sort((a, b) => (all ? String(a.shopname).localeCompare(String(b.shopname)) : 0) || b.units - a.units).map((a) => (all ? [a.shop, a.shopname, a.area] : []).concat([a.matcode, a.name, a.sub, a.price, a.units, Math.round(a.net), a.pu, Math.round(a.pn), pc(a.units, a.pu), pc(a.net, a.pn), a.stock])));
    const csv = '﻿' + L.map((x) => x.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'Matcode_Performance_' + (all ? 'by_shop' : shMatShop) + '_' + I.pd + '_' + I.to + '.csv'; document.body.appendChild(a); a.click(); a.remove(); }); }
dash.draw('tb_shop', (el) => { const r = shAgg(), I = shInfo(), N = PC.isNet();
  PC.table(el, 'tb_shop', r, { key: ['shop'], def: 'c', q: 'shop', limit: 2000, cols: [{ f: 'shop', label: 'รหัส' }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'type', label: 'ประเภทสาขา' }, ...shCols(I, N),
    { f: N ? 'units' : 'net', label: (N ? 'QTY ' : 'Net Amount ') + ((I && I.cs) || ''), num: true, fmt: PC.nf }, { f: 'asp', label: 'ราคาเฉลี่ย/ชิ้น', num: true, fmt: PC.nf }, { f: 'staff', label: 'พนักงานที่ขาย', num: true, fmt: PC.nf },
    { f: 'stock', label: 'Stock', num: true, fmt: PC.nf }, { f: 'aged', label: 'Stock เก่า', num: true, fmt: PC.nf }] }); });
dash.draw('sh_sum', (el) => { const r = shAgg(); if (!r) { el.textContent = ''; return; } const N = PC.isNet(); const sold = r.filter((x) => x.units > 0); const tc = d3.sum(r, (x) => x.c), tt = d3.sum(r, (x) => x.target || 0); const hit = r.filter((x) => x.ach != null && x.ach >= 1).length, wt = r.filter((x) => x.ach != null).length;
  el.textContent = 'สาขาที่มียอด ' + PC.nf(sold.length) + ' สาขา · ยอดรวม ' + PC.mfmt(Math.round(tc)) + (tt ? ' · Target ' + PC.mfmt(Math.round(tt)) + ' (' + PC.pf(tc / tt) + ') · ถึง Target ' + PC.nf(hit) + ' จาก ' + PC.nf(wt) + ' สาขา' : ''); });
dash.onData(() => { document.querySelectorAll('#f-shperiod').forEach((s) => { s.value = dash.params().shperiod || 'mtd'; }); document.querySelectorAll('#wrap-shweek').forEach((n) => { n.hidden = (dash.params().shperiod || 'mtd') !== 'week'; }); });
document.querySelectorAll('#f-shperiod').forEach((s) => s.addEventListener('change', () => dash.setParams({ shperiod: s.value })));

/* ---------- Ranking Area: export landscape image (Region + Daily + cumulative) ---------- */
const RKX = (() => {
  const C = { bg: '#ffffff', fg: '#1d1d1b', mu: '#6b6a66', line: '#e4e2dc', grid: '#ecebe6', ok: '#23874f', warn: '#b7791f', bad: '#c63d36' };
  const col = (a) => (a == null ? C.mu : a >= 1 ? C.ok : a >= 0.9 ? C.warn : C.bad);
  const zoneRows = () => { const all = PC.rows('area_rank'), ad = PC.rows('area_day'); if (!all) return []; const st = PC.P().stype, f = rkF(), N = PC.isNet(), d = rDate();
    return all.filter((x) => x.stype === st && window.PC_ZONES.includes(x.area)).sort((a, b) => (b[f.ach] ?? -1) - (a[f.ach] ?? -1)).map((x) => { const y = (ad || []).find((z) => z.stype === st && z.area === x.area && z.date === d) || {};
      return { ...x, areas: new Set(all.filter((z) => z.stype === st && !window.PC_ZONES.includes(z.area) && z.area !== 'ALL' && PCzone(z.area) === x.area).map((z) => z.area)).size, dval: y[f.d] ?? 0, dach: y[f.ach] ?? null, mom: x[N ? 'mom_net' : 'mom_units'] }; }); };
  const fit = (g, s, w) => { if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; };
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const draw = async () => {
    try { await document.fonts.ready; } catch (e) {}
    const FF = getComputedStyle(document.body).fontFamily || 'sans-serif'; const F = (w, s) => w + ' ' + s + 'px ' + FF;
    const f = rkF(), N = PC.isNet(), d = rDate(), rk = rkRows() || [], rd = rdRows() || [], zr = zoneRows(); const ar = PC.rows('area_rank'); const r0 = ar && ar[0];
    const W = 2000, P = 48, GAP = 32, ROW = 64; const n = Math.max(rk.length, rd.length);
    const H = P + 110 + 94 + 50 + 250 + 30 + 40 + 50 + 34 + n * ROW + 14 + P; const S = 2;
    const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d'); g.scale(S, S); g.textBaseline = 'alphabetic';
    g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
    // header
    let y = P + 34; g.fillStyle = C.fg; g.font = F(700, 34); g.fillText('Prepay Dashboard · Ranking Area · ' + PC.mlabel(), P, y);
    const p = PC.P(); const ws = (PC.rows('watch_serials') || [])[0]; const sa = ws && ws.sales_asof ? String(ws.sales_asof) : ''; const upd = r0 ? (sa && sa.slice(0, 10) === r0.today ? 'อัปเดตถึง ' + PC.day(sa.slice(0, 10)) + ' ' + sa.slice(11, 16) + ' น. (บิลล่าสุด)' : 'ข้อมูลถึง ' + PC.day(r0.today)) + ' · วันที่ ' + r0.elapsed + '/' + r0.days : '';
    const meta = [upd, d ? 'Daily: ' + PC.day(d) : '', p.area !== 'ALL' ? 'Filter: ' + p.area : '', p.stype !== 'ALL' ? 'ประเภทสาขา: ' + p.stype : ''].filter(Boolean).join('  ·  ');
    g.font = F(400, 20); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText(meta, W - P, y); g.textAlign = 'left';
    const tot = rkTot('area_rank'), dtot = rkTot('area_day'); y += 44;
    y -= 20; { const TW = (W - 2 * P - 3 * 20) / 4, TH = 120; const tiles = [
        ['Daily · % เทียบ Target ต่อวัน' + (d ? ' (' + PC.day(d) + ')' : ''), dtot ? PC.pf(dtot[f.ach]) : '–', dtot ? col(dtot[f.ach]) : C.fg, dtot ? 'Target ต่อวัน ' + PC.mfmt(dtot[f.tpd]) + ' · ยอด ' + PC.mfmt(dtot[f.d]) : ''],
        ['สะสม · % เทียบ Target ถึงวันนี้', tot ? PC.pf(tot[f.ach]) : '–', tot ? col(tot[f.ach]) : C.fg, tot ? 'Target ถึงวันนี้ ' + PC.mfmt(tot[f.ttd]) + ' · ยอดสะสม ' + PC.mfmt(tot[f.act]) : ''],
        ['Target ทั้งเดือน', tot ? PC.mfmt(tot[f.tgt]) : '–', C.fg, tot && tot[f.need] != null ? 'ต้องทำต่อวันเพื่อให้ถึง Target เดือน ' + PC.mfmt(tot[f.need]) : ''],
        ['วันที่ผ่านไปของเดือน', r0 ? r0.elapsed + ' / ' + r0.days + ' วัน' : '–', C.fg, r0 ? 'ข้อมูลถึง ' + PC.day(r0.today) : '']];
      tiles.forEach((t, i) => { const x = P + i * (TW + 20); g.fillStyle = C.bg; rr(g, x, y, TW, TH, 10); g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
        g.font = F(400, 17); g.fillStyle = C.mu; g.fillText(fit(g, t[0], TW - 36), x + 18, y + 32); g.font = F(700, 40); g.fillStyle = t[2]; g.fillText(t[1], x + 18, y + 78);
        g.font = F(400, 16); g.fillStyle = C.mu; g.fillText(fit(g, t[3], TW - 36), x + 18, y + 106); }); y += TH + 20; }
    y += 26; g.fillStyle = C.line; g.fillRect(P, y, W - 2 * P, 2);
    // region cards
    y += 46; g.fillStyle = C.fg; g.font = F(700, 26); g.fillText('สรุปราย Region', P, y); y += 18;
    const cw = (W - 2 * P - 2 * GAP) / 3, ch = 236 + 30;
    zr.forEach((z, i) => { const x = P + i * (cw + GAP); g.fillStyle = C.bg; rr(g, x, y, cw, ch, 10); g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
      g.save(); rr(g, x, y, cw, ch, 10); g.clip(); g.fillStyle = col(z[f.ach]); g.fillRect(x, y, cw, 7); g.restore();
      g.fillStyle = C.fg; g.font = F(700, 26); g.fillText('#' + (i + 1) + ' ' + z.area, x + 22, y + 46);
      g.font = F(400, 17); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText(PC.nf(z.areas) + ' Area · ' + PC.nf(z.shops) + ' สาขา', x + cw - 22, y + 46); g.textAlign = 'left';
      g.font = F(700, 50); g.fillStyle = col(z[f.ach]); const big = PC.pf(z[f.ach]); g.fillText(big, x + 22, y + 104); const bw = g.measureText(big).width; g.font = F(400, 17); g.fillStyle = C.mu; g.fillText('ยอดสะสมเทียบ Target ถึงวันนี้', x + 34 + bw, y + 102);
      const items = [['Target ถึงวันนี้', PC.mfmt(z[f.ttd])], ['ยอดสะสม', PC.mfmt(z[f.act])], ['ยอดรายวัน', PC.mfmt(z.dval) + (z.dach == null ? '' : ' (' + PC.pf(z.dach) + ')'), col(z.dach)], ['MoM', z.mom == null ? '–' : (z.mom > 0 ? '+' : z.mom < 0 ? '−' : '') + PC.pf(Math.abs(z.mom)), z.mom == null ? C.fg : z.mom >= 0 ? C.ok : C.bad], ['Target ทั้งเดือน', PC.mfmt(z[f.tgt])], ['ต้องทำต่อวัน', z[f.need] == null ? '—' : PC.mfmt(z[f.need])]];
      const hw = (cw - 44 - 24) / 2; items.forEach((it, k) => { const cx = x + 22 + (k % 2) * (hw + 24), cy = y + 146 + Math.floor(k / 2) * 30; g.font = F(400, 17); g.fillStyle = C.mu; g.fillText(it[0], cx, cy); g.font = F(600, 18); g.fillStyle = it[2] || C.fg; g.textAlign = 'right'; g.fillText(it[1], cx + hw, cy); g.textAlign = 'left'; }); });
    zr.forEach((z, i) => { let x0 = P + i * (cw + GAP) + 22; const y0 = y + 246; const ds = ZDAYS(z.area); if (!ds.length) return; const S = ZSUM(ds);
      const seg = (t, c, w) => { g.font = F(w || 400, 15); g.fillStyle = c || C.mu; g.fillText(t, x0, y0); x0 += g.measureText(t).width; };
      const dd = rDate(); const x1 = ds.find((q) => q.date === dd) || ds[ds.length - 1]; seg('%ACH วันนี้ (' + PC.day(x1.date) + ') '); seg(x1.a == null ? '–' : PC.pf(x1.a), col(x1.a), 700); seg(' · ' + PC.mfmt(x1.v) + ' / Target ต่อวัน ' + PC.mfmt(x1.t)); });
    y += ch + 40;
    // two rankings
    const lw = (W - 2 * P - GAP) / 2;
    const list = (x, title, rows, rankK, actK, tgtK, tgtL, win) => { let yy = y + 10; g.fillStyle = C.fg; g.font = F(700, 26); g.fillText(fit(g, title, lw), x, yy); yy += 34;
      g.font = F(400, 15); g.fillStyle = C.mu; g.fillText('#', x, yy); g.fillText('Area · ยอด / ' + tgtL, x + 40, yy); const bx = x + lw * 0.47, bwid = lw * 0.4; g.fillText('เทียบ Target (เส้น = 100%)', bx, yy); g.textAlign = 'right'; g.fillText('%', x + lw, yy); g.textAlign = 'left';
      yy += 10; g.fillStyle = C.line; g.fillRect(x, yy, lw, 2); const mx = Math.max(1.2, d3.max(rows, (r) => r[f.ach] || 0) * 1.05);
      rows.forEach((r, i) => { const top = yy + i * ROW; if (i) { g.fillStyle = C.grid; g.fillRect(x, top, lw, 1); }
        g.font = F(600, 18); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText(String(r[rankK]), x + 26, top + 37); g.textAlign = 'left';
        g.font = F(500, 19); g.fillStyle = C.fg; g.fillText(fit(g, r.area.replace(/^UPC - /, ''), bx - x - 56), x + 40, top + 22); g.font = F(400, 15); g.fillStyle = C.mu; g.fillText(fit(g, PC.mfmt(r[actK]) + ' / ' + PC.mfmt(r[tgtK]) + (rankK === 'drank' && r[f.done] ? ' · ✓ ถึง Target เดือนแล้ว (Target เฉลี่ย/วัน)' : ''), bx - x - 56), x + 40, top + 40); if (win && window.RKSUB) { g.font = F(400, 14); g.fillStyle = C.mu; g.fillText(fit(g, window.RKSUB(r.area, win).replace(/^ · /, ''), bx - x - 56), x + 40, top + 57); }
        const by = top + 22; g.fillStyle = C.grid; rr(g, bx, by, bwid, 16, 8); g.fill(); const a = Math.max(0, r[f.ach] || 0); const fw = Math.max(0, Math.min(1, a / mx)) * bwid; if (fw > 0) { g.fillStyle = col(r[f.ach]); rr(g, bx, by, Math.max(fw, 16), 16, 8); g.fill(); }
        g.fillStyle = C.fg; g.fillRect(bx + bwid / mx - 1, by - 4, 2.5, 24);
        g.font = F(700, 19); g.fillStyle = col(r[f.ach]); g.textAlign = 'right'; g.fillText(r[f.ach] == null ? '–' : PC.pf(r[f.ach]), x + lw, top + 37); g.textAlign = 'left'; }); };
    const ml = PC.mlabel();
    list(P, 'Daily Ranking · ' + ml + ' ' + (d ? PC.day(d) : '') + ' เทียบ Target ต่อวัน', rd, 'drank', f.d, f.tpd, 'Target ต่อวัน', d ? [d, d] : null);
    list(P + lw + GAP, 'Ranking ยอดสะสม · ' + ml + ' เดือนนี้เทียบ Target ถึงวันนี้', rk, 'rank', f.act, f.ttd, 'Target ถึงวันนี้', r0 ? [r0.today.slice(0, 8) + '01', r0.today] : null);
    g.font = F(400, 15); g.fillStyle = C.mu; g.fillText((PC.tgProxy && PC.tgProxy() ? '⚠️ Target ' + PC.mon(PC.tgProxy().month) + ' ยังไม่ออก ใช้ Target ' + PC.mon(PC.tgProxy().src) + ' อ้างอิง  ·  ' : '') + 'สี: เขียว ≥ 100% · ส้ม 90–99% · แดง < 90%  ·  Target ต่อวัน (Rollover) = (Target เดือน − ยอดจริงก่อนวันนั้น) ÷ วันที่เหลือรวมวันนั้น (Area ที่ถึง Target เดือนแล้วใช้ Target เดือน ÷ จำนวนวัน)  ·  ส่งออกจาก Prepay Dashboard ' + new Date().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }), P, H - P + 6);
    return { cv, name: 'Prepay_Ranking_' + (N ? 'Net' : 'QTY') + '_' + (d || 'latest') + (p.area !== 'ALL' ? '_' + p.area.replace(/[^\w]+/g, '') : '') + '.png' };
  };
  const show = (cv, name) => cv.toBlob((blob) => { const url = URL.createObjectURL(blob); const m = document.createElement('div'); m.className = 'pc-xmodal';
    const box = document.createElement('div'); box.className = 'pc-xbox'; const bt = document.createElement('div'); bt.className = 'pc-xbtns';
    const a = document.createElement('a'); a.className = 'pri'; a.href = url; a.download = name; a.textContent = '⬇ ดาวน์โหลด PNG';
    const file = new File([blob], name, { type: 'image/png' }); const sh = document.createElement('button'); sh.type = 'button'; sh.textContent = 'แชร์ / บันทึกลงรูปภาพ'; sh.onclick = () => navigator.share({ files: [file], title: name }).catch(() => {});
    const cl = document.createElement('button'); cl.type = 'button'; cl.textContent = '✕ ปิด'; const hint = document.createElement('span'); hint.className = 'hint'; hint.textContent = 'ถ้าดาวน์โหลดไม่ได้: กดค้างที่รูป (มือถือ) หรือคลิกขวา › บันทึกรูปภาพ (PC)';
    bt.append(a); if (navigator.canShare && navigator.canShare({ files: [file] })) bt.append(sh); bt.append(cl, hint);
    const img = new Image(); img.src = url; img.alt = name; box.append(bt, img); m.append(box); document.body.append(m);
    const close = () => { m.remove(); URL.revokeObjectURL(url); }; cl.onclick = close; m.onclick = (e) => { if (e.target === m) close(); };
    try { a.click(); } catch (e) {} }, 'image/png');
  return { draw, show, C, rr, fit };
})();
/* ---------- Ranking Area: shops of the Areas still under 100% MTD (Nami 12 Dec 2026) - table + PNG / share to LINE ---------- */
const GAP = (() => {
  let sel = '';
  const areas = () => { const f = rkF(); return (rkRows() || []).filter((r) => r[f.ach] != null && r[f.ach] < 1).sort((a, b) => a[f.ach] - b[f.ach]); };
  const cur = () => { const a = areas(); return a.find((x) => x.area === sel) || a[0] || null; };
  const shopRows = (area) => {
    const N = PC.isNet(), d = rDate(); if (!d) return []; const m = d.slice(0, 7), dim = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(), el = +d.slice(8, 10), st = PC.P().stype;
    const sh = new Map((PC.all('shops') || []).map((x) => [String(x.shop), x])), acc = new Map();
    for (const t of PC.all('targets') || []) { if (t.month !== m) continue; const s = sh.get(String(t.shop)); if (!s || s.area !== area || (st !== 'ALL' && s.stype !== st)) continue;
      acc.set(String(t.shop), { shop: String(t.shop), name: s.name || t.shop, stype: s.stype || '', ord: s.stype_order ?? 9, tgt: N ? +t.target_net || 0 : +t.target_units || 0, day: 0, mtd: 0 }); }
    for (const r of PC.all('enriched') || []) { if (r.month !== m || r.date > d) continue; const a = acc.get(String(r.shop)); if (!a) continue; const v = N ? +r.net || 0 : +r.units || 0; a.mtd += v; if (r.date === d) a.day += v; }
    return [...acc.values()].map((a) => { const before = a.mtd - a.day, rem = a.tgt - before, tpd = rem > 0 ? rem / (dim - el + 1) : a.tgt / dim, ttd = a.tgt / dim * el;
      return { ...a, tpd, dach: tpd > 0 ? a.day / tpd : null, ttd, ach: ttd > 0 ? a.mtd / ttd : null, gap: a.mtd - ttd }; }).sort((x, y) => (x.ach ?? 9) - (y.ach ?? 9) || x.mtd - y.mtd);
  };
  const nm = (a) => String(a).replace(/^UPC - /, '');
  // PNG of one Area
  const png = async (A) => {
    try { await document.fonts.ready; } catch (e) {}
    const C = RKX.C, FF = getComputedStyle(document.body).fontFamily || 'sans-serif', F = (w, s) => w + ' ' + s + 'px ' + FF, f = rkF(), N = PC.isNet(), d = rDate(), rows = shopRows(A.area).sort((x, y) => (y.ach ?? -1) - (x.ach ?? -1) || y.mtd - x.mtd) /* image: %MTD high -> low */, M = (v) => (N ? '฿' + PC.nf(Math.round(v)) : PC.nf(Math.round(v * 10) / 10));
    const col = (a) => (a == null ? C.mu : a >= 1 ? C.ok : a >= 0.9 ? C.warn : C.bad), W = 1400, rh = 46, top = 250, H = top + 48 + rows.length * rh + 70, sc = 2;
    const cv = document.createElement('canvas'); cv.width = W * sc; cv.height = H * sc; const g = cv.getContext('2d'); g.scale(sc, sc); g.fillStyle = C.bg; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    g.fillStyle = C.fg; g.font = F(700, 34); g.fillText('📍 ' + nm(A.area) + ' · รายสาขา', 40, 48);
    g.font = F(400, 18); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText('Prepay Dashboard · ' + PC.mlabel() + ' · ' + PC.day(d), W - 40, 48); g.textAlign = 'left';
    const tile = (x, lab, big, sub, c) => { RKX.rr(g, x, 84, 430, 130, 12); g.strokeStyle = C.line; g.lineWidth = 1.5; g.stroke(); g.fillStyle = C.mu; g.font = F(400, 17); g.fillText(lab, x + 20, 112); g.fillStyle = c; g.font = F(700, 40); g.fillText(big, x + 20, 156); g.fillStyle = C.mu; g.font = F(400, 16); g.fillText(RKX.fit(g, sub, 395), x + 20, 194); };
    const dA = (PC.rows('area_day') || []).find((z) => z.stype === PC.P().stype && z.area === A.area && z.date === d) || {};
    tile(40, 'ยอดวันนี้ (' + PC.day(d) + ')', PC.pf(dA[f.ach] ?? null), M(dA[f.d] || 0) + ' / Target ต่อวัน ' + M(dA[f.tpd] || 0), col(dA[f.ach]));
    tile(485, 'ยอดสะสม MTD เทียบ Target ถึงวันนี้', PC.pf(A[f.ach]), M(A[f.act]) + ' / ' + M(A[f.ttd]) + ' · Gap ' + M(A[f.act] - A[f.ttd]), col(A[f.ach]));
    const nb = rows.filter((r) => r.ach != null && r.ach < 1).length; tile(930, 'สาขาที่ MTD ยังไม่ถึง 100%', nb + ' / ' + rows.length + ' สาขา', 'ยอดวันนี้ = 0 : ' + rows.filter((r) => r.day <= 0).length + ' สาขา', nb ? C.bad : C.ok);
    const cx = [40, 90, 560, 720, 860, 960, 1120, 1260], hd = ['#', 'สาขา', 'ยอดวันนี้', 'Target/วัน', '%วันนี้', 'ยอด MTD', 'Target ถึงวันนี้', '%MTD'];
    g.font = F(600, 16); g.fillStyle = C.mu; hd.forEach((h, i) => { g.textAlign = i >= 2 ? 'right' : 'left'; g.fillText(h, i >= 2 ? (cx[i + 1] || W - 40) - 10 : cx[i], top + 24); }); g.strokeStyle = C.line; g.beginPath(); g.moveTo(40, top + 46); g.lineTo(W - 40, top + 46); g.stroke();
    rows.forEach((r, i) => { const y = top + 48 + i * rh + rh / 2; if (i % 2) { g.fillStyle = '#f7f6f2'; g.fillRect(40, y - rh / 2, W - 80, rh); }
      g.textAlign = 'left'; g.fillStyle = C.mu; g.font = F(400, 17); g.fillText(String(i + 1), cx[0], y); g.fillStyle = C.fg; g.font = F(500, 18); g.fillText(RKX.fit(g, r.name.replace(/^True Shop /, ''), cx[2] - cx[1] - 120), cx[1], y);
      g.textAlign = 'right'; const R = (i2, t, c, w) => { g.fillStyle = c || C.fg; g.font = F(w || 400, 18); g.fillText(t, (cx[i2 + 1] || W - 40) - 10, y); };
      R(2, M(r.day), r.day <= 0 ? C.bad : C.fg, 600); R(3, M(r.tpd), C.mu); R(4, PC.pf(r.dach), col(r.dach), 600); R(5, M(r.mtd), C.fg, 600); R(6, M(r.ttd), C.mu); R(7, PC.pf(r.ach), col(r.ach), 700); });
    g.textAlign = 'left'; g.fillStyle = C.mu; g.font = F(400, 14); g.fillText('สี: เขียว ≥ 100% · ส้ม 90–99% · แดง < 90% · Target ต่อวัน (Rollover) = (Target เดือน − ยอดก่อนวันนั้น) ÷ วันที่เหลือรวมวันนั้น · Target ถึงวันนี้ = Target เดือน ÷ วันในเดือน × วันที่ผ่านไป', 40, H - 30);
    return new Promise((res) => cv.toBlob((b) => res(new File([b], 'Prepay_' + nm(A.area).replace(/[^A-Za-z0-9]+/g, '_') + '_' + d + '.png', { type: 'image/png' })), 'image/png'));
  };
  const save = (fs) => fs.forEach((f, i) => setTimeout(() => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }, i * 400));
  const share = async (fs) => { try { if (navigator.canShare && navigator.canShare({ files: fs })) { await navigator.share({ files: fs, title: 'Prepay · Area ที่ยังไม่ถึง 100%' }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } save(fs); };
  return { areas, cur, shopRows, png, share, save, nm, set: (a) => { sel = a; } };
})();
dash.draw('mtdgap_seg', (el) => { const f = rkF(), A = GAP.areas(), c = GAP.cur(); el.replaceChildren(...A.map((a) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = GAP.nm(a.area) + ' ' + PC.pf(a[f.ach]); b.setAttribute('aria-pressed', String(c && a.area === c.area)); b.onclick = () => { GAP.set(a.area); render(); }; return b; }));
  function render() { const c2 = GAP.cur(); el.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(c2 && A[i].area === c2.area))); const t = document.querySelector('[data-draw="tb_mtdgap"]'), n = document.querySelector('[data-draw="mtdgap_note"]'); if (t) drawGapTable(t); if (n) drawGapNote(n); }
  if (!A.length) el.textContent = '🎉 ทุก Area ยอดสะสมถึง Target ถึงวันนี้แล้ว'; });
const drawGapNote = (el) => { const c = GAP.cur(), f = rkF(); if (!c) { el.textContent = ''; return; } const r = GAP.shopRows(c.area), nb = r.filter((x) => x.ach != null && x.ach < 1).length;
  el.textContent = GAP.nm(c.area) + ' · MTD ' + PC.pf(c[f.ach]) + ' · ยอดสะสม ' + PC.mfmt(c[f.act]) + ' / Target ถึงวันนี้ ' + PC.mfmt(c[f.ttd]) + ' · สาขาที่ยังไม่ถึง ' + nb + ' / ' + r.length + ' สาขา · ยอดวันนี้ตามวันที่ ' + PC.day(rDate()) + ' · Area ที่ยังไม่ถึง 100%: ' + GAP.areas().length + ' Area'; };
const drawGapTable = (el) => { const c = GAP.cur(); const rows = c ? GAP.shopRows(c.area) : [];
  PC.table(el, 'tb_mtdgap', rows, { key: ['shop'], def: 'ach', dir: 1, cols: [
    { f: 'name', label: 'สาขา', wrap: true }, { f: 'stype', label: 'ประเภท' },
    { f: 'day', label: 'ยอดวันนี้', num: true, fmt: (v) => PC.mfmt(v) }, { f: 'tpd', label: 'Target ต่อวัน', num: true, fmt: (v) => PC.mfmt(v) },
    { f: 'dach', label: '% วันนี้', num: true, pill: (d) => (d.dach == null ? ['mute', '–'] : [d.dach >= 1 ? 'ok' : d.dach >= 0.9 ? 'warn' : 'bad', PC.pf(d.dach)]) },
    { f: 'mtd', label: 'ยอดสะสม MTD', num: true, fmt: (v) => PC.mfmt(v) }, { f: 'ttd', label: 'Target ถึงวันนี้', num: true, fmt: (v) => PC.mfmt(v) },
    { f: 'ach', label: '% MTD', num: true, pill: (d) => (d.ach == null ? ['mute', '–'] : [d.ach >= 1 ? 'ok' : d.ach >= 0.9 ? 'warn' : 'bad', PC.pf(d.ach)]) },
    { f: 'gap', label: 'Gap MTD', num: true, fmt: (v) => (v >= 0 ? '+' : '') + PC.mfmt(v) } ] }); };
dash.draw('mtdgap_note', drawGapNote);
dash.draw('tb_mtdgap', drawGapTable);
if (!window.PC_GAP_BOUND) { window.PC_GAP_BOUND = true;
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#gap-share, #gap-png, #gap-all'); if (!b) return; const t0 = b.textContent; b.disabled = true; b.textContent = '⏳ กำลังสร้างรูป…';
    try { if (b.id === 'gap-all') { const fs = []; for (const a of GAP.areas()) fs.push(await GAP.png(a)); if (fs.length) await GAP.share(fs); }
      else { const c = GAP.cur(); if (c) { const f = await GAP.png(c); if (b.id === 'gap-png') GAP.save([f]); else await GAP.share([f]); } } }
    catch (err) { console.error(err); } finally { b.disabled = false; b.textContent = t0; } }); }
/* ---------- Ranking Area: LINE text summary (button "L") ---------- */
const RKLINE = () => {
  const f = rkF(), N = PC.isNet(), d = rDate(), p = PC.P(); const ar = PC.rows('area_rank'); const r0 = ar && ar[0];
  const tot = rkTot('area_rank') || {}, dtot = rkTot('area_day') || {}; const rd = rdRows() || [], rk = rkRows() || [];
  const B = (v) => '฿' + PC.nf(Math.round(v || 0)), U = (v) => PC.nf(Math.round((v || 0) * 10) / 10) + ' ซิม', M = (v) => (N ? B(v) : U(v));
  const pf = (a) => (a == null ? '–' : PC.pf(a)), dot = (a) => (a == null ? '⚪' : a >= 1 ? '🟢' : a >= 0.9 ? '🟡' : '🔴');
  const nm = (a) => a.replace(/^UPC - /, '');
  const ws = (PC.rows('watch_serials') || [])[0]; const sa = ws && ws.sales_asof ? String(ws.sales_asof) : '';
  const tm = sa && sa.slice(0, 10) === d ? ' (ข้อมูลถึง ' + sa.slice(11, 16) + ' น.)' : '';
  const L = [];
  L.push('📊 Prepay Dashboard · สรุปยอด ' + PC.mlabel());
  L.push('📅 ' + (d ? PC.day(d) : '') + tm);
  const tpx = PC.tgProxy && PC.tgProxy(); if (tpx) L.push('⚠️ Target ' + PC.mon(tpx.month) + ' ยังไม่ออก ใช้ Target ' + PC.mon(tpx.src) + ' อ้างอิง');
  const flt = [p.area !== 'ALL' ? '📍 ' + p.area : '', p.stype !== 'ALL' ? '🏪 ' + p.stype : ''].filter(Boolean).join(' · '); if (flt) L.push(flt);
  // today
  const dAct = dtot[f.d] || 0, dT = dtot[f.tpd] || 0, dGap = dT - dAct;
  L.push('', '━━━━━━━━━━━━', '☀️ ยอดวันนี้');
  L.push('💰 ' + B(dtot.net) + '  |  📱 ' + U(dtot.units));
  L.push('🎯 Target วันนี้ ' + M(dT));
  L.push(dot(dtot[f.ach]) + ' Achievement วันนี้ ' + pf(dtot[f.ach]));
  L.push(dGap > 0 ? '📉 Gap วันนี้: ขาดอีก ' + M(dGap) : '✅ ทะลุ Target วันนี้ +' + M(-dGap));
  // MTD
  const mAct = tot[f.act] || 0, mTtd = tot[f.ttd] || 0, mTgt = tot[f.tgt] || 0, gapTd = mTtd - mAct, gapM = mTgt - mAct, left = r0 ? r0.left : 0;
  L.push('', '━━━━━━━━━━━━', '📆 ยอดสะสม MTD' + (r0 ? ' (' + (+r0.today.slice(8, 10) > 1 ? '1–' : '') + (+r0.today.slice(8, 10)) + ' ' + PC.day(r0.today).replace(/^\d+\s*/, '') + ')' : ''));
  L.push('💰 ' + B(tot.act_net) + '  |  📱 ' + U(tot.act_units));
  L.push(mTtd === mTgt ? '🎯 Target เดือน ' + M(mTgt) : '🎯 Target ถึงวันนี้ ' + M(mTtd) + ' · Target เดือน ' + M(mTgt));
  L.push(dot(tot[f.ach]) + ' Achievement MTD ' + pf(tot[f.ach]) + (tot[f.full] != null && mTtd !== mTgt ? ' (ของ Target เดือน ' + pf(tot[f.full]) + ')' : ''));
  if (mTtd !== mTgt) L.push(gapTd > 0 ? '📉 Gap ถึงวันนี้: ขาดอีก ' + M(gapTd) : '✅ เกิน Target ถึงวันนี้ +' + M(-gapTd));
  L.push(gapM > 0 ? '🔥 ต้องทำเพิ่มอีก ' + M(gapM) + ' ให้ถึง Target เดือน' + (left > 0 ? ' (≈ ' + M(gapM / left) + '/วัน · เหลือ ' + left + ' วัน)' : '') : '🎉 ถึง Target เดือนแล้ว +' + M(-gapM));
  const medal = ['🥇', '🥈', '🥉'], num = ['1️⃣', '2️⃣', '3️⃣'];
  const top = (rows, ak, vk, tk, icons) => rows.slice(0, 3).map((r, i) => icons[i] + ' ' + nm(r.area) + ' ' + pf(r[ak]) + ' (' + M(r[vk]) + ' / ' + M(r[tk]) + ')');
  const dv = rd.filter((r) => r[f.ach] != null), mv = rk.filter((r) => r[f.ach] != null);
  const lowD = [...dv].sort((a, b) => a[f.ach] - b[f.ach] || a[f.d] - b[f.d]), lowM = [...mv].sort((a, b) => a[f.ach] - b[f.ach]);
  L.push('', '━━━━━━━━━━━━', '🏆 Top 3 Achievement วันนี้', ...top(dv, f.ach, f.d, f.tpd, medal));
  L.push('', '🆘 3 อันดับ Achievement ต่ำสุดวันนี้', ...top(lowD, f.ach, f.d, f.tpd, num));
  L.push('', '━━━━━━━━━━━━', '🏆 Top 3 Achievement MTD', ...top(mv, f.ach, f.act, f.ttd, medal));
  L.push('', '🆘 3 อันดับ Achievement MTD ต่ำสุด', ...top(lowM, f.ach, f.act, f.ttd, num));
  return L.join('\n');
};
if (!window.PC_RKLINE_BOUND) { window.PC_RKLINE_BOUND = true;
  const RKPASS = '944c0533242b363788a46eae05b982069f17724030ca780af603d478b4d461e9';   // SHA-256 of the access code
  const sha = async (t) => { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  const askPass = () => new Promise((res) => { const m = document.createElement('div'); m.className = 'pc-xmodal'; const box = document.createElement('form'); box.className = 'pc-xbox'; box.style.width = 'min(340px, 90vw)';
    const t = document.createElement('b'); t.textContent = '🔒 กรอกรหัสเพื่อสร้างข้อความ LINE';
    const inp = document.createElement('input'); inp.type = 'password'; inp.inputMode = 'numeric'; inp.autocomplete = 'off'; inp.placeholder = 'รหัส'; inp.setAttribute('aria-label', 'รหัส'); inp.style.cssText = 'font:inherit;font-size:18px;padding:10px;border:1px solid var(--color-border-line);border-radius:8px;background:var(--color-panel);color:var(--color-fg);letter-spacing:2px';
    const er = document.createElement('span'); er.style.cssText = 'color:var(--color-bad);font-size:var(--cds-font-size-caption);min-height:1em';
    const bt = document.createElement('div'); bt.className = 'pc-xbtns'; const ok = document.createElement('button'); ok.type = 'submit'; ok.className = 'pri'; ok.textContent = 'ยืนยัน'; const cl = document.createElement('button'); cl.type = 'button'; cl.textContent = 'ยกเลิก'; bt.append(ok, cl);
    box.append(t, inp, er, bt); m.append(box); document.body.append(m); setTimeout(() => inp.focus(), 30);
    const done = (v) => { m.remove(); res(v); }; cl.onclick = () => done(false); m.onclick = (ev) => { if (ev.target === m) done(false); };
    box.onsubmit = async (ev) => { ev.preventDefault(); if ((await sha(inp.value.trim())) === RKPASS) done(true); else { er.textContent = 'รหัสไม่ถูกต้อง'; inp.value = ''; inp.focus(); } }; });
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#rk-line'); if (!b) return;
    if (!(await askPass())) return;
    let txt = ''; try { txt = RKLINE(); } catch (err) { console.error(err); return; }
    const m = document.createElement('div'); m.className = 'pc-xmodal'; const box = document.createElement('div'); box.className = 'pc-xbox'; const bt = document.createElement('div'); bt.className = 'pc-xbtns';
    const ta = document.createElement('textarea'); ta.className = 'pc-ltext'; ta.value = txt; ta.setAttribute('aria-label', 'ข้อความสรุปสำหรับ LINE'); box.style.width = 'min(620px, 94vw)';
    const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'pri'; cp.textContent = '📋 คัดลอกข้อความ';
    const copy = async () => { try { await navigator.clipboard.writeText(ta.value); } catch (er) { ta.select(); document.execCommand('copy'); } cp.textContent = '✓ คัดลอกแล้ว'; setTimeout(() => (cp.textContent = '📋 คัดลอกข้อความ'), 1800); };
    cp.onclick = copy;
    const ln = document.createElement('a'); ln.className = 'line'; ln.textContent = 'ส่งใน LINE'; ln.target = '_blank'; ln.rel = 'noopener'; ln.onclick = () => { ln.href = 'https://line.me/R/share?text=' + encodeURIComponent(ta.value); };
    ln.href = 'https://line.me/R/share?text=' + encodeURIComponent(txt);
    const cl = document.createElement('button'); cl.type = 'button'; cl.textContent = '✕ ปิด';
    const hint = document.createElement('span'); hint.className = 'hint'; hint.textContent = 'แก้ข้อความได้ก่อนคัดลอก · ใช้ตามตัวกรอง Area / ประเภทสาขา / วันที่ / Net-QTY ที่เลือกอยู่';
    bt.append(cp, ln, cl, hint); box.append(bt, ta); m.append(box); document.body.append(m);
    const close = () => m.remove(); cl.onclick = close; m.onclick = (ev) => { if (ev.target === m) close(); }; }); }
if (!window.PC_RKX_BOUND) { window.PC_RKX_BOUND = true;
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#rk-export'); if (!b) return; b.disabled = true; const t = b.textContent; b.textContent = 'กำลังสร้างรูป…';
    try { const { cv, name } = await RKX.draw(); RKX.show(cv, name); } catch (err) { console.error(err); } finally { b.disabled = false; b.textContent = t; } }); }

/* ---------- Aging Sim (stock aging buckets + watch levels) ---------- */
const AG = [
  { k: 'a0_90', label: '0–90 วัน', lv: 'ปกติ', act: 'ขายตามปกติ', c: 'var(--ag0)' },
  { k: 'a91_180', label: '91–180 วัน', lv: 'เฝ้าระวัง', act: 'ติดตามและดันขายก่อนเกิน 180 วัน', c: 'var(--ag1)' },
  { k: 'a181_270', label: '181–270 วัน', lv: 'เสี่ยง', act: 'เร่งขาย / จัดโปร / โยกไปสาขาที่ขายดี', c: 'var(--ag2)' },
  { k: 'a271_365', label: '271–365 วัน', lv: 'เสี่ยงสูง', act: 'โยกด่วนไปสาขาที่ขายได้ / ให้พนักงานเสนอขายก่อน', c: 'var(--ag3)' },
  { k: 'a365p', label: 'เกิน 365 วัน', lv: 'วิกฤต', act: 'ตรวจสอบว่าซิมยังเปิดใช้งานได้ / ระบายเป็นลำดับแรก (ขายก่อนล็อตใหม่ จัดโปร หรือโยกสาขา)', c: 'var(--ag4)' } ];
const agBase = () => { const st = PC.rows('stock_by_shop'), sh = PC.rows('shops'), mt = PC.rows('matcodes'); if (!st || !sh || !mt) return null; const p = PC.P();
  const S = new Map(sh.map((r) => [String(r.shop), r])), M = new Map(mt.map((r) => [String(r.matcode), r])); const out = [];
  for (const r of st) { const s = S.get(String(r.shop)); if (!s) continue; const m = M.get(String(r.matcode)) || {}; const g = m.group || 'อื่น ๆ';
    if (!PCin(s.area, p.area) || (p.stype !== 'ALL' && s.stype !== p.stype) || (p.group !== 'ALL' && g !== p.group) || (p.shop !== 'ALL' && String(r.shop) !== p.shop)) continue;
    out.push({ shop: String(r.shop), name: s.name || r.shop, area: s.area || '-', zone: PCzone(s.area) || '-', group: g, price: +m.price || 0, b: AG.map((a) => +r[a.k] || 0), qty: +r.qty || 0 }); }
  return out; };
const agSum = (rows, keyf) => { const m = new Map(); for (const r of rows) { const k = keyf(r); const a = m.get(k) || { key: k, b: [0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0], qty: 0 }; r.b.forEach((n, i) => { a.b[i] += n; a.v[i] += n * r.price; }); a.qty += r.qty; m.set(k, a); }
  return [...m.values()].map((a) => ({ ...a, old: a.b[2] + a.b[3] + a.b[4], oldp: a.qty ? (a.b[2] + a.b[3] + a.b[4]) / a.qty : 0 })); };
const agLevel = (b) => (b[4] > 0 ? 4 : b[3] > 0 ? 3 : b[2] > 0 ? 2 : b[1] > 0 ? 1 : 0);
dash.draw('t_expired', (el) => { const r = agBase(); el.dataset.field = 'qty'; el.textContent = r ? PC.nf(d3.sum(r, (x) => x.b[2] + x.b[3] + x.b[4])) : '—'; });
dash.draw('ag_asof', (el) => { const st = PC.rows('stock_by_shop'); const a = st && st[0] && st[0].asof; el.textContent = a ? 'Stock ณ ' + PC.day(a.slice(0, 10)) + (a.length > 10 ? ' ' + a.slice(11) + ' น.' : '') + ' · คำอธิบายระดับเฝ้าระวัง' : 'คำอธิบาย'; });
for (const n of ['ag_leg1', 'ag_leg2']) dash.draw(n, (el) => { el.replaceChildren(...AG.map((a) => { const s = document.createElement('span'); const i = document.createElement('i'); i.style.background = a.c; s.append(i, a.label + ' · ' + a.lv); return s; })); });
dash.draw('ag_take', (el) => { const r = agBase(); el.replaceChildren(); if (!r) return; const T = agSum(r, () => 'ALL')[0]; if (!T) { el.textContent = 'ไม่มีซิมในสต็อกตาม Filter'; return; }
  const ar = agSum(r, (x) => x.area).filter((a) => a.qty >= 50).sort((a, b) => b.oldp - a.oldp)[0]; const gr = agSum(r, (x) => x.group).sort((a, b) => b.old - a.old)[0];
  const B = (s) => { const b = document.createElement('b'); b.textContent = s; return b; };
  el.append('ซิมในระบบ ', B(PC.nf(T.qty)), ' ชิ้น · อายุไม่เกิน 90 วัน ', B(PC.pf(T.b[0] / T.qty)), ' · ต้องเฝ้าระวัง (91–180 วัน) ', B(PC.nf(T.b[1])), ' ชิ้น · อายุเกิน 180 วัน ', B(PC.nf(T.old) + ' ชิ้น (' + PC.pf(T.oldp) + ')'), ' มูลค่า ', B('฿' + PC.nf(Math.round(T.v[2] + T.v[3] + T.v[4]))), ' · ในจำนวนนี้เกิน 365 วัน ', B(PC.nf(T.b[4])), ' ชิ้น');
  if (ar && ar.old) el.append(' · Area ที่มีสัดส่วนซิมเกิน 180 วันสูงสุด ', B(ar.key + ' ' + PC.pf(ar.oldp)));
  if (gr && gr.old) el.append(' · Type Sim ที่ค้างมากสุด ', B(gr.key + ' ' + PC.nf(gr.old) + ' ชิ้น')); });
dash.draw('ag_tiles', (el) => { const r = agBase(); el.replaceChildren(); if (!r) return; const T = agSum(r, () => 'ALL')[0] || { b: [0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0], qty: 0 };
  AG.forEach((a, i) => { const d = document.createElement('div'); d.className = 'pc-tile pc-agtile'; d.style.setProperty('--agc', a.c);
    const l = document.createElement('span'); l.className = 'pc-tile-l'; const lv = document.createElement('span'); lv.className = 'lv'; lv.textContent = a.lv; l.append(lv, ' · ' + a.label);
    const b = document.createElement('span'); b.className = 'pc-big'; b.textContent = PC.nf(T.b[i]);
    const s = document.createElement('span'); s.className = 'pc-sub'; s.textContent = (T.qty ? PC.pf(T.b[i] / T.qty) : '–') + ' ของ Stock · ฿' + PC.nf(Math.round(T.v[i]));
    const s2 = document.createElement('span'); s2.className = 'pc-sub'; s2.textContent = a.act; d.append(l, b, s, s2); el.append(d); }); });
const agBars = (el, rows, zoneHead) => { el.replaceChildren(); for (const a of rows) { const row = document.createElement('div'); row.className = 'pc-agrow' + (a.z ? ' z' : '');
    const l = document.createElement('span'); l.className = 'l'; l.textContent = a.label; l.title = a.label; const s = document.createElement('span'); s.className = 's';
    AG.forEach((g, i) => { if (!a.b[i]) return; const x = document.createElement('i'); x.style.width = (a.b[i] / a.qty) * 100 + '%'; x.style.background = g.c; x.title = g.label + ': ' + PC.nf(a.b[i]) + ' (' + PC.pf(a.b[i] / a.qty) + ')'; s.append(x); });
    const v = document.createElement('span'); v.className = 'v'; v.textContent = '>180: ' + PC.nf(a.old) + ' (' + PC.pf(a.oldp) + ')'; if (a.oldp >= 0.1) v.style.color = 'var(--ag3)'; else if (a.oldp >= 0.05) v.style.color = 'var(--ag2)';
    row.title = a.label + ' · Stock ' + PC.nf(a.qty) + ' · ' + AG.map((g, i) => g.label + ' ' + PC.nf(a.b[i])).join(' · '); row.append(l, s, v); el.append(row); } };
dash.draw('c_ag_area', (el) => { const r = agBase(); if (!r) { el.replaceChildren(); return; } const zs = agSum(r, (x) => x.zone).sort((a, b) => b.oldp - a.oldp), as = agSum(r, (x) => x.area); const out = [];
  for (const z of zs) { out.push({ ...z, label: z.key + ' (รวม)', z: true }); for (const a of as.filter((x) => PCzone(x.key) === z.key).sort((a, b) => b.oldp - a.oldp)) out.push({ ...a, label: a.key.replace(/^UPC - /, '') }); }
  agBars(el, out); });
dash.draw('c_ag_group', (el) => { const r = agBase(); if (!r) { el.replaceChildren(); return; } agBars(el, agSum(r, (x) => x.group).sort((a, b) => b.old - a.old || b.qty - a.qty).map((a) => ({ ...a, label: a.key }))); });
const agShops = () => { const r = agBase(), en = PC.rows('enriched'); if (!r) return null; const p = PC.P(); const lv = dash.params().aglv ?? 'risk';
  const today = en && en.reduce((a, x) => (x.date > a ? x.date : a), ''); const from = today ? SA.add(today, -27) : ''; const sold = new Map();
  if (en) for (const x of en) if (x.date >= from && (p.group === 'ALL' || x.group === p.group)) sold.set(String(x.shop), (sold.get(String(x.shop)) || 0) + x.units);
  const nm = new Map(r.map((x) => [x.shop, x])); return agSum(r, (x) => x.shop).map((a) => { const s = nm.get(a.key); const L = agLevel(a.b);
    return { shop: a.key, name: s.name, area: s.area, qty: a.qty, b0: a.b[0], b1: a.b[1], b2: a.b[2], b3: a.b[3], b4: a.b[4], old: a.old, oldp: a.oldp, oldv: Math.round(a.v[2] + a.v[3] + a.v[4]), sold28: sold.get(a.key) || 0, L, act: AG[L].act }; })
    .filter((x) => (lv === 'all' ? true : lv === 'risk' ? x.L >= 2 : x.L === +lv)); };
dash.draw('f_aglv', (sel) => { const o = [['risk', 'เสี่ยงขึ้นไป (เกิน 180 วัน)'], ['4', 'วิกฤต (เกิน 365 วัน)'], ['3', 'เสี่ยงสูง (271–365 วัน)'], ['2', 'เสี่ยง (181–270 วัน)'], ['1', 'เฝ้าระวัง (91–180 วัน)'], ['all', 'ทุกสาขา']];
  sel.replaceChildren(...o.map(([v, t]) => new Option(t, v))); sel.value = String(dash.params().aglv ?? 'risk'); sel.onchange = () => dash.setParams({ aglv: sel.value }); });
dash.draw('ag_shop_sum', (el) => { const r = agShops(); if (!r) { el.textContent = ''; return; } const c = [0, 0, 0, 0, 0]; r.forEach((x) => c[x.L]++);
  el.textContent = PC.nf(r.length) + ' สาขา · ' + AG.map((a, i) => (c[i] ? a.lv + ' ' + PC.nf(c[i]) : '')).filter(Boolean).reverse().join(' · ') + ' · ซิมเกิน 180 วันรวม ' + PC.nf(d3.sum(r, (x) => x.old)) + ' ชิ้น มูลค่า ฿' + PC.nf(d3.sum(r, (x) => x.oldv)); });
dash.draw('tb_ag_shop', (el) => PC.table(el, 'tb_ag_shop', agShops(), { key: ['shop'], def: 'old', q: 'agshop', cols: [
  { f: 'L', label: 'ระดับ', num: true, pill: (d) => ['ag' + d.L, AG[d.L].lv] }, { f: 'shop', label: 'รหัส' }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'qty', label: 'Stock รวม', num: true, fmt: PC.nf },
  { f: 'b0', label: '0–90', num: true, fmt: PC.nf }, { f: 'b1', label: '91–180', num: true, fmt: PC.nf }, { f: 'b2', label: '181–270', num: true, fmt: PC.nf }, { f: 'b3', label: '271–365', num: true, fmt: PC.nf }, { f: 'b4', label: '> 365', num: true, fmt: PC.nf },
  { f: 'old', label: 'เกิน 180 วัน', num: true, fmt: PC.nf, bar: true }, { f: 'oldp', label: '% ของ Stock', num: true, fmt: PC.pf }, { f: 'oldv', label: 'มูลค่าเกิน 180 วัน (฿)', num: true, fmt: PC.nf }, { f: 'sold28', label: 'ขาย 28 วัน (QTY)', num: true, fmt: PC.nf } ] }));
const agSerials = () => { const a = PC.rows('aging_serials'), sh = PC.rows('shops'), mt = PC.rows('matcodes'); if (!a || !sh || !mt) return null; const p = PC.P(); const sv = String(dash.params().agser ?? 'all');
  const S = new Map(sh.map((r) => [String(r.shop), r])), M = new Map(mt.map((r) => [String(r.matcode), r])); const out = [];
  for (const r of a) { const s = S.get(String(r.shop)); if (!s) continue; const m = M.get(String(r.matcode)) || {}; const g = m.group || 'อื่น ๆ';
    if (!PCin(s.area, p.area) || (p.stype !== 'ALL' && s.stype !== p.stype) || (p.group !== 'ALL' && g !== p.group) || (p.shop !== 'ALL' && String(r.shop) !== p.shop)) continue;
    const L = r.aging > 365 ? 4 : r.aging > 270 ? 3 : 2; if (sv !== 'all' && L !== +sv) continue; out.push({ L, serial: r.serial, shop_name: s.name || r.shop, area: s.area, matcode: r.matcode, name: m.name || r.matcode, group: g, price: m.price ?? null, first: r.first, aging: r.aging, location: r.location }); }
  return out; };
dash.draw('ag_ser_sum', (el) => { const r = agSerQ(); if (!r) { el.textContent = ''; return; } const c = [0, 0, 0, 0, 0]; r.forEach((x) => c[x.L]++);
  el.textContent = PC.nf(r.length) + ' Serial' + (r.length > 1000 ? ' (ตารางแสดง 1,000 รายการแรก · Export CSV ได้ครบ)' : '') + ' · วิกฤต (เกิน 365 วัน) ' + PC.nf(c[4]) + ' · เสี่ยงสูง (271–365) ' + PC.nf(c[3]) + ' · เสี่ยง (180–270) ' + PC.nf(c[2]); });
dash.draw('tb_exp', (el) => PC.table(el, 'tb_exp', agSerials(), { key: ['serial'], def: 'aging', q: 'exp', limit: 1000, cols: [
  { f: 'L', label: 'ระดับ', num: true, pill: (d) => ['ag' + d.L, AG[d.L].lv] }, { f: 'aging', label: 'Aging (วัน)', num: true, fmt: PC.nf }, { f: 'serial', label: 'Serial' }, { f: 'shop_name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' },
  { f: 'matcode', label: 'Matcode' }, { f: 'name', label: 'สินค้า', wrap: true }, { f: 'group', label: 'Type Sim' }, { f: 'price', label: 'ราคาป้าย', num: true, fmt: PC.nf }, { f: 'first', label: 'รับเข้าครั้งแรก', fmt: PC.day }, { f: 'location', label: 'ที่เก็บ' } ] }));

const AGS_COLS = [['L', 'ระดับ'], ['aging', 'Aging (วัน)'], ['serial', 'Serial'], ['shop_name', 'สาขา'], ['area', 'Area'], ['matcode', 'Matcode'], ['name', 'สินค้า'], ['group', 'Type Sim'], ['price', 'ราคาป้าย'], ['first', 'รับเข้าครั้งแรก'], ['location', 'ที่เก็บ']];
const agSerQ = () => { const r = agSerials(); if (!r) return null; const q = (PC.queries.exp || '').trim().toLowerCase(); return q ? r.filter((d) => AGS_COLS.some(([f]) => String(d[f] ?? '').toLowerCase().includes(q))) : r; };
dash.draw('f_agser', (sel) => { const o = [['all', 'ทั้งหมด (เกิน 180 วัน)'], ['4', 'วิกฤต · เกิน 365 วัน'], ['3', 'เสี่ยงสูง · 271–365 วัน'], ['2', 'เสี่ยง · 180–270 วัน']];
  sel.replaceChildren(...o.map(([v, t]) => new Option(t, v))); sel.value = String(dash.params().agser ?? 'all'); sel.onchange = () => dash.setParams({ agser: sel.value }); });
if (!window.PC_AGCSV_BOUND) { window.PC_AGCSV_BOUND = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#ag-csv'); if (!b) return; const r = (agSerQ() || []).slice().sort((x, y) => y.aging - x.aging); const p = PC.P();
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [AGS_COLS.map(([, l]) => l).join(',')].concat(r.map((d) => AGS_COLS.map(([f]) => f === 'L' ? AG[d.L].lv : f === 'serial' || f === 'matcode' ? '="' + d[f] + '"' : esc(d[f])).join(',')));
    const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }); const st = PC.rows('stock_by_shop'); const asof = (st && st[0] && st[0].asof || '').slice(0, 10);
    const sv = String(dash.params().agser ?? 'all'); const name = 'Aging_Serial_' + (sv === 'all' ? 'over180' : ['', '', '180-270', '271-365', 'over365'][+sv]) + (p.area !== 'ALL' ? '_' + p.area.replace(/[^\w]+/g, '') : '') + (asof ? '_' + asof : '') + '.csv';
    const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- watched serials: export PNG (overview / shop summary) ---------- */
/* nearest expiry of the unsold SIMs in a shop: date + days left (from the latest sales date) */
const WEX = (v) => { if (!v) return '–'; const r = PC.rows('watch_serials'); const t = String((r && r[0] && r[0].sales_asof) || '').slice(0, 10); const d = t ? SA.diff(t, v) : null;
  return PC.day(v) + (d == null ? '' : d < 0 ? ' (เลยมา ' + -d + ' วัน)' : d === 0 ? ' (วันนี้)' : ' (อีก ' + d + ' วัน)'); };
/* shop summary: Unidentified shops and names that are not True shops go to the bottom */
const WLAST = (d) => d.area === 'Unidentified' || !/^True /i.test(String(d.name || ''));
/* area lists: real areas first, then Unidentified, then serials with no shop (not in stock) */
const WALAST = (a) => (!a ? 2 : a === 'Unidentified' ? 1 : 0);
const WXP = (() => {
  const C = RKX.C, rr = RKX.rr, fit = RKX.fit; const SC = { sold: C.ok, in_stock: C.bad, not_found: C.warn };
  const setup = async (W, H) => { try { await document.fonts.ready; } catch (e) {} const FF = getComputedStyle(document.body).fontFamily || 'sans-serif';
    const S = 2, cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d'); g.scale(S, S); g.fillStyle = C.bg; g.fillRect(0, 0, W, H); return { cv, g, F: (w, s) => w + ' ' + s + 'px ' + FF }; };
  const asof = () => { const r = PC.rows('watch_serials'); const x = r && r[0]; return x ? 'ขายถึง ' + PC.day(x.sales_asof.slice(0, 10)) + ' ' + x.sales_asof.slice(11) + ' น. · Stock ณ ' + PC.day(x.stock_asof.slice(0, 10)) + ' ' + x.stock_asof.slice(11) + ' น.' : ''; };
  const head = (g, F, W, P, title) => { g.fillStyle = C.fg; g.font = F(700, 34); g.fillText(fit(g, title, W * 0.62), P, P + 34); g.font = F(400, 20); g.fillStyle = C.mu; g.textAlign = 'right';
    const p = PC.P(); g.fillText([asof(), p.area !== 'ALL' ? 'Filter: ' + p.area : '', p.shop !== 'ALL' ? 'สาขา ' + p.shop : ''].filter(Boolean).join('  ·  '), W - P, P + 34); g.textAlign = 'left'; g.fillStyle = C.line; g.fillRect(P, P + 56, W - 2 * P, 2); return P + 100; };
  const foot = (g, F, P, H) => { g.font = F(400, 15); g.fillStyle = C.mu; g.fillText('สี: เขียว = ขายแล้ว · แดง = ยังไม่ขาย (ยังอยู่ใน Stock) · ส้ม = ไม่พบใน Stock และยังไม่พบการขาย  ·  ส่งออกจาก Prepay Dashboard ' + new Date().toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }), P, H - P + 6); };
  const fname = (k) => 'Watch_Serial_' + k + '_' + new Date().toISOString().slice(0, 10) + '.png';
  const overview = async () => { const r = wRows() || []; const N = r.length || 1; const cnt = (s) => wCount(r, s);
    const by = new Map(); for (const x of r) { const a = by.get(x.area) || { area: x.area, n: 0, s: 0, nf: 0 }; a.n++; if (x.status === 'sold') a.s++; if (x.status === 'not_found') a.nf++; by.set(x.area, a); }
    const areas = [...by.values()].sort((a, b) => WALAST(a.area) - WALAST(b.area) || b.n - b.s - (a.n - a.s) || b.n - a.n);
    const sold = r.filter((x) => x.status === 'sold' && x.sold_date); const dmap = d3.rollup(sold, (v) => v.length, (x) => x.sold_date); let cum = 0; const days = [...dmap.keys()].sort().map((d) => { cum += dmap.get(d); return { d, n: dmap.get(d), c: cum }; });
    const W = 2000, P = 48, ROW = 40, nr = Math.max(areas.length, days.length, 1); const H = P + 100 + 170 + 40 + 120 + 60 + nr * ROW + 10 + P;
    const { cv, g, F } = await setup(W, H); let y = head(g, F, W, P, 'ติดตามซิมใกล้หมดอายุ · ' + (wList() === 'ALL' ? 'ทุกเดือน (รวม)' : wList() || ''));
    // tiles
    const sv = sold.reduce((a, x) => a + (x.sold_net || 0), 0); const left = r.filter((x) => x.status === 'in_stock');
    const tiles = [['Serial ที่ติดตาม', PC.nf(r.length), C.fg, PC.nf(new Set(r.map((x) => x.shop)).size) + ' สาขา · ' + PC.nf(new Set(r.map((x) => x.area)).size) + ' Area'],
      ['ขายแล้ว', PC.nf(cnt('sold')), C.ok, PC.pf(cnt('sold') / N) + ' ของทั้งหมด · Net ฿' + PC.nf(Math.round(sv))], ['ยังไม่ขาย (ยังอยู่ใน Stock)', PC.nf(cnt('in_stock')), C.bad, PC.nf(new Set(left.map((x) => x.shop)).size) + ' สาขายังต้องขาย'],
      ['ไม่พบใน Stock และยังไม่พบการขาย', PC.nf(cnt('not_found')), C.warn, 'อาจโอนออก / ตัดสต็อก / Serial ไม่ถูกต้อง']];
    const tw = (W - 2 * P - 3 * 24) / 4; tiles.forEach(([l, v, c, s], i) => { const x = P + i * (tw + 24); rr(g, x, y, tw, 150, 10); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
      g.save(); rr(g, x, y, tw, 150, 10); g.clip(); g.fillStyle = c; g.fillRect(x, y, tw, 6); g.restore();
      g.font = F(400, 19); g.fillStyle = C.mu; g.fillText(fit(g, l, tw - 40), x + 22, y + 42); g.font = F(700, 52); g.fillStyle = c; g.fillText(v, x + 22, y + 102); g.font = F(400, 17); g.fillStyle = C.mu; g.fillText(fit(g, s, tw - 40), x + 22, y + 132); });
    y += 150 + 50;
    // progress bar
    g.fillStyle = C.fg; g.font = F(700, 26); g.fillText('ความคืบหน้าการขาย', P, y); y += 20; let bx = P; const BW = W - 2 * P;
    g.save(); rr(g, P, y, BW, 30, 8); g.clip(); g.fillStyle = C.grid; g.fillRect(P, y, BW, 30); for (const k of ['sold', 'in_stock', 'not_found']) { const w = (cnt(k) / N) * BW; g.fillStyle = SC[k]; g.fillRect(bx, y, w, 30); bx += w; } g.restore();
    y += 58; let lx = P; for (const k of ['sold', 'in_stock', 'not_found']) { g.fillStyle = SC[k]; g.fillRect(lx, y - 14, 16, 16); g.font = F(400, 19); g.fillStyle = C.fg; const s = WS[k][0] + ' ' + PC.nf(cnt(k)) + ' (' + PC.pf(cnt(k) / N) + ')'; g.fillText(s, lx + 24, y); lx += g.measureText(s).width + 60; }
    y += 50;
    // two columns
    const cw = (W - 2 * P - 48) / 2, x1 = P, x2 = P + cw + 48;
    g.fillStyle = C.fg; g.font = F(700, 22); g.fillText('ราย Area', x1, y); g.fillText('ขายได้รายวัน (สะสม)', x2, y); y += 16;
    const mx = Math.max(1, ...areas.map((a) => a.n)); areas.forEach((a, i) => { const ty = y + i * ROW; g.font = F(400, 18); g.fillStyle = C.fg; g.fillText(fit(g, a.area || 'ไม่พบใน Stock (SLoc)', cw * 0.32), x1, ty + 26);
      const bx0 = x1 + cw * 0.34, bw = cw * 0.4; g.fillStyle = C.grid; rr(g, bx0, ty + 12, bw, 18, 9); g.fill(); g.save(); rr(g, bx0, ty + 12, (a.n / mx) * bw, 18, 9); g.clip(); let xx = bx0;
      for (const [v, c] of [[a.s, C.ok], [a.n - a.s - a.nf, C.bad], [a.nf, C.warn]]) { const w = (v / mx) * bw; g.fillStyle = c; g.fillRect(xx, ty + 12, w, 18); xx += w; } g.restore();
      g.font = F(400, 17); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText('ขายแล้ว ' + a.s + ' / ' + a.n + ' · ' + PC.pf(a.s / a.n), x1 + cw, ty + 26); g.textAlign = 'left'; });
    if (!days.length) { g.font = F(400, 18); g.fillStyle = C.mu; g.fillText('ยังไม่พบ Serial ในรายการนี้ในรายงานการขาย', x2, y + 26); }
    days.forEach((d, i) => { const ty = y + i * ROW; g.font = F(400, 18); g.fillStyle = C.fg; g.fillText(PC.day(d.d), x2, ty + 26); const bx0 = x2 + cw * 0.22, bw = cw * 0.5;
      g.fillStyle = C.grid; rr(g, bx0, ty + 12, bw, 18, 9); g.fill(); g.fillStyle = C.ok; rr(g, bx0, ty + 12, Math.max(18, (d.c / N) * bw), 18, 9); g.fill();
      g.font = F(400, 17); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText('ขาย ' + d.n + ' · สะสม ' + d.c + ' (' + PC.pf(d.c / N) + ')', x2 + cw, ty + 26); g.textAlign = 'left'; });
    foot(g, F, P, H); return { cv, name: fname('Overview') }; };
  const shops = async () => { const r = wRows() || []; const by = new Map();
    for (const x of r) { const k = x.shop || x.shop_name; const a = by.get(k) || { name: x.shop_name, area: x.area, n: 0, s: 0, nf: 0 }; a.n++; if (x.status === 'sold') a.s++; else if (x.expiry && (!a.ex || x.expiry < a.ex)) a.ex = x.expiry; if (x.status === 'not_found') a.nf++; by.set(k, a); }
    const rows = [...by.values()].map((a) => ({ ...a, left: a.n - a.s - a.nf, pct: a.s / a.n })).sort((a, b) => (WLAST(a) ? 1 : 0) - (WLAST(b) ? 1 : 0) || b.left - a.left || b.n - a.n || String(a.name).localeCompare(String(b.name), 'th'));
    const W = 2000, P = 48, ROW = 44; const H = P + 100 + 60 + 50 + rows.length * ROW + 40 + P; const { cv, g, F } = await setup(W, H);
    let y = head(g, F, W, P, 'ติดตามซิมใกล้หมดอายุ · สรุปรายสาขา · ' + (wList() === 'ALL' ? 'ทุกเดือน (รวม)' : wList() || ''));
    const tot = { n: r.length, s: wCount(r, 'sold'), nf: wCount(r, 'not_found') }; g.font = F(400, 22); g.fillStyle = C.fg;
    g.fillText(PC.nf(rows.length) + ' สาขา · ติดตาม ' + PC.nf(tot.n) + ' Serial · ขายแล้ว ' + PC.nf(tot.s) + ' (' + PC.pf(tot.s / Math.max(1, tot.n)) + ') · ยังไม่ขาย ' + PC.nf(tot.n - tot.s - tot.nf) + ' · ไม่พบใน Stock ' + PC.nf(tot.nf), P, y); y += 50;
    const cols = [['#', 50, 'r'], ['สาขา', 460, 'l'], ['Area', 280, 'l'], ['ติดตาม', 120, 'r'], ['ยังไม่ขาย', 140, 'r'], ['ขายแล้ว', 120, 'r'], ['ไม่พบใน Stock', 160, 'r'], ['หมดอายุใกล้สุด', 260, 'l'], ['ความคืบหน้า', 314, 'l']];
    const xs = []; let cx = P; for (const c of cols) { xs.push(cx); cx += c[1]; }
    g.font = F(600, 18); g.fillStyle = C.mu; cols.forEach((c, i) => { if (c[2] === 'r') { g.textAlign = 'right'; g.fillText(c[0], xs[i] + c[1] - 12, y); } else { g.textAlign = 'left'; g.fillText(c[0], xs[i] + (i >= 7 ? 24 : 0), y); } }); g.textAlign = 'left';
    y += 14; g.fillStyle = C.line; g.fillRect(P, y, W - 2 * P, 2);
    rows.forEach((d, i) => { const ty = y + i * ROW; if (i % 2) { g.fillStyle = '#f7f6f2'; g.fillRect(P, ty + 2, W - 2 * P, ROW); }
      const vals = [String(i + 1), d.name, d.area, PC.nf(d.n), PC.nf(d.left), PC.nf(d.s), d.nf ? PC.nf(d.nf) : '–', WEX(d.ex)];
      vals.forEach((v, k) => { const c = cols[k]; g.font = F(k === 4 ? 700 : 400, 19); g.fillStyle = k === 4 && d.left ? C.bad : k === 5 && d.s ? C.ok : k === 0 ? C.mu : C.fg;
        if (c[2] === 'r') { g.textAlign = 'right'; g.fillText(v, xs[k] + c[1] - 12, ty + 30); } else { g.textAlign = 'left'; g.fillText(fit(g, v, c[1] - 16 - (k === 7 ? 24 : 0)), xs[k] + (k === 7 ? 24 : 0), ty + 30); } }); g.textAlign = 'left';
      const bx0 = xs[8] + 24, bw = 170; g.fillStyle = C.grid; rr(g, bx0, ty + 15, bw, 16, 8); g.fill(); g.save(); rr(g, bx0, ty + 15, bw, 16, 8); g.clip(); let xx = bx0;
      for (const [v, c] of [[d.s, C.ok], [d.left, C.bad], [d.nf, C.warn]]) { const w = (v / d.n) * bw; g.fillStyle = c; g.fillRect(xx, ty + 15, w, 16); xx += w; } g.restore();
      g.font = F(700, 18); g.fillStyle = d.pct >= 1 ? C.ok : d.pct > 0 ? C.warn : C.bad; g.textAlign = 'right'; g.fillText(PC.pf(d.pct), W - P, ty + 30); g.textAlign = 'left'; });
    foot(g, F, P, H); return { cv, name: fname('Shops') }; };
  return { overview, shops };
})();
if (!window.PC_WXP_BOUND) { window.PC_WXP_BOUND = true;
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#w-exp-ov, #w-exp-shop'); if (!b) return; b.disabled = true; const t = b.textContent; b.textContent = 'กำลังสร้างรูป…';
    try { const { cv, name } = await (b.id === 'w-exp-ov' ? WXP.overview() : WXP.shops()); RKX.show(cv, name); } catch (err) { console.error(err); } finally { b.disabled = false; b.textContent = t; } }); }

/* ---------- missing matcodes: simplified view (by shop / by matcode, chips) ---------- */
const gShort = (n) => String(n || '').replace(/^TMH\d /, '').replace(/_VAS| MULTI/g, '').trim();
const gShop = (n) => String(n || '').replace(/^True (Shop|shop|Move Shop) /, '');
const gQ = (r) => { const q = (PC.queries.gap || '').trim().toLowerCase(); return q ? r.filter((x) => [x.name, x.shop, x.matcode, x.mname, x.group, x.area].some((v) => String(v ?? '').toLowerCase().includes(q))) : r; };
const gTot = (lvl) => { const r = gapRows(false); if (!r) return null; const u = r.filter((x) => x.level === lvl); return { shops: new Set(u.map((x) => x.shop)).size, mats: new Set(u.map((x) => x.matcode)).size, n: u.length, sold: u.reduce((a, x) => a + (x.sold28_shop || 0), 0) }; };
dash.draw('g_urgent', (el) => { const g = gTot('urgent'); el.textContent = g ? PC.nf(g.shops) : '—'; });
dash.draw('g_urgent_sub', (el) => { const g = gTot('urgent'); el.textContent = g ? 'รวม ' + PC.nf(g.n) + ' รายการที่ต้องเติม (' + PC.nf(g.mats) + ' Matcode) · เคยขายรวม ' + PC.nf(g.sold) + ' ชิ้นใน 28 วัน' : ''; });
dash.draw('g_core', (el) => { const g = gTot('core'); el.textContent = g ? PC.nf(g.shops) : '—'; });
dash.draw('g_core_sub', (el) => { const g = gTot('core'); el.textContent = g ? 'รวม ' + PC.nf(g.n) + ' รายการที่ควรมี (' + PC.nf(g.mats) + ' Matcode)' : ''; });
dash.draw('g_shops', (el) => { const r = gapRows(true); el.textContent = r ? PC.nf(new Set(r.map((x) => x.shop)).size) : '—'; });
dash.draw('g_shops_sub', (el) => { const r = gapRows(true), s = gapScope(); el.textContent = r && s ? 'จาก ' + PC.nf(s.length) + ' สาขาที่เลือก' : ''; });
dash.draw('f_gview', (sel) => { sel.replaceChildren(new Option('ตามสาขา (สาขานี้ขาดอะไร)', 'shop'), new Option('ตาม Matcode (Matcode นี้ขาดที่สาขาไหน)', 'mat')); sel.value = dash.params().gview || 'shop'; sel.onchange = () => dash.setParams({ gview: sel.value }); });
const gChip = (cls, txt, tip) => { const c = document.createElement('span'); c.className = 'gchip ' + cls; c.textContent = txt; if (tip) c.title = tip; return c; };
const gGroups = () => { const r = gapRows(true); if (!r) return null; const v = dash.params().gview || 'shop'; const ord = { urgent: 0, core: 1, other: 2 };
  const by = new Map(); for (const x of gQ(r)) { const k = v === 'shop' ? x.shop : x.matcode; const a = by.get(k) || { k, x, items: [], u: 0, sold: 0 }; a.items.push(x); if (x.level === 'urgent') { a.u++; a.sold += x.sold28_shop || 0; } by.set(k, a); }
  const out = [...by.values()].sort((a, b) => b.u - a.u || b.items.length - a.items.length || b.sold - a.sold); out.forEach((a) => a.items.sort((p, q) => ord[p.level] - ord[q.level] || (q.sold28_shop || 0) - (p.sold28_shop || 0) || gapSort(p, q))); return { v, out }; };
const G_LIMIT = 150;
dash.draw('g_list_note', (el) => { const G = gGroups(); el.textContent = G ? (G.v === 'shop' ? PC.nf(G.out.length) + ' สาขา' : PC.nf(G.out.length) + ' Matcode') + ' · เรียงจากรายการด่วนมากสุด' + (G.out.length > G_LIMIT ? ' · แสดง ' + G_LIMIT + ' แรก (ค้นหาหรือดูตารางด้านล่างเพื่อดูทั้งหมด)' : '') : ''; });
dash.draw('c_gap_list', (el) => { el.replaceChildren(); const G = gGroups(); if (!G) return;
  if (!G.out.length) { const e = document.createElement('p'); e.className = 'pc-note'; e.style.padding = '12px'; e.textContent = 'ไม่มีสาขาที่ขาด Matcode ตามตัวกรองนี้ 👍'; el.append(e); return; }
  for (const a of G.out.slice(0, G_LIMIT)) { const row = document.createElement('div'); row.className = 'pc-grow'; const h = document.createElement('div'); h.className = 'h'; const b = document.createElement('b'); const s1 = document.createElement('span'); const s2 = document.createElement('span'); s2.className = 'cnt';
    const n = a.items.length, c = n - a.u;
    if (G.v === 'shop') { b.textContent = gShop(a.x.name); s1.textContent = a.x.area + ' · รหัส ' + a.x.shop; s2.append('ขาด ' + n + ' Matcode'); if (a.u) { const em = document.createElement('em'); em.textContent = ' · ด่วน ' + a.u; s2.append(em); } }
    else { b.textContent = gShort(a.x.mname); s1.textContent = a.x.group + ' · ' + priceTxt(a.x.price) + ' · มีใน ' + PC.pf(a.x.carry_pct) + ' ของสาขา · ขายทุกสาขา ' + PC.nf(a.x.sold28_all) + ' ชิ้น/28 วัน'; s2.append('ขาด ' + n + ' สาขา'); if (a.u) { const em = document.createElement('em'); em.textContent = ' · ด่วน ' + a.u; s2.append(em); } }
    h.append(b, s1, s2); const ch = document.createElement('div');
    for (const x of a.items) { const cls = x.level === 'urgent' ? 'u' : x.level === 'core' ? 'c' : 'o';
      const name = G.v === 'shop' ? gShort(x.mname) : gShop(x.name); const txt = name + (x.level === 'urgent' ? ' · เคยขาย ' + x.sold28_shop : '');
      const tip = (G.v === 'shop' ? x.group + ' · ' + priceTxt(x.price) + ' · Matcode ' + x.matcode : x.area + ' · รหัส ' + x.shop) + ' · ' + GL[x.level][0] + (x.level === 'urgent' ? ' (สาขานี้ขาย ' + x.sold28_shop + ' ชิ้นใน 28 วัน แต่ Stock = 0)' : '');
      ch.append(gChip(cls, txt, tip)); }
    row.append(h, ch); el.append(row); } });

/* ---------- Matcode lookup: shops that sold + when it sells best ---------- */
const MQ = (() => {
  const TH_WD = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
  const sel = () => { const mt = PC.rows('matcodes'); if (!mt) return null; const v = String(dash.params().mq || ''); let m = mt.find((x) => String(x.matcode) === v);
    if (!m) { const r = PC.rows('enriched'); if (!r) return null; const I = mInfo(); const by = d3.rollup(r.filter((x) => x.date >= (I ? I.from : '') && x.date <= (I ? I.to : '9')), (a) => d3.sum(a, (x) => x.units), (x) => x.matcode); const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0]; m = top && mt.find((x) => String(x.matcode) === String(top[0])); if (m) m = { ...m, auto: true }; }
    return m || null; };
  const rows = (m, from, to) => { const r = PC.rows('enriched'); if (!r || !m) return []; const p = PC.P();
    return r.filter((x) => String(x.matcode) === String(m.matcode) && x.date >= from && x.date <= to && PCin(x.area, p.area) && (p.stype === 'ALL' || x.stype === p.stype) && (p.shop === 'ALL' || String(x.shop) === p.shop)); };
  const ytd = (m) => { const I = mInfo(); return I ? rows(m, I.today.slice(0, 4) + '-01-01', I.today) : []; };
  return { TH_WD, sel, rows, ytd };
})();
const mqInput = () => document.getElementById('q-mq');
dash.draw('dl_mq', (el) => { const mt = PC.rows('matcodes'); if (!mt) return; el.replaceChildren(...mt.filter((m) => m.status !== 'EOL' || true).map((m) => { const o = document.createElement('option'); o.value = m.matcode; o.label = m.name + ' · ' + (m.group || ''); o.textContent = m.matcode + ' · ' + m.name; return o; })); });
if (!window.PC_MQ_BOUND) { window.PC_MQ_BOUND = true;
  const apply = (inp) => { const v = inp.value.trim(); if (!v) { dash.setParams({ mq: '' }); return; } const mt = PC.rows('matcodes') || []; const lv = v.toLowerCase();
    const m = mt.find((x) => String(x.matcode) === v) || mt.find((x) => String(x.matcode).startsWith(v)) || mt.find((x) => String(x.name).toLowerCase() === lv) || mt.find((x) => String(x.name).toLowerCase().includes(lv));
    if (m) dash.setParams({ mq: String(m.matcode) }); };
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'q-mq') apply(e.target); });
  let mqT = 0; document.addEventListener('input', (e) => { if (!e.target || e.target.id !== 'q-mq') return; const inp = e.target; const v = inp.value.trim(); clearTimeout(mqT);
    if (!v) { dash.setParams({ mq: '' }); return; } const mt = PC.rows('matcodes') || [];
    if (mt.some((x) => String(x.matcode) === v)) { apply(inp); return; } mqT = setTimeout(() => { const lv = v.toLowerCase(); const hits = mt.filter((x) => String(x.matcode).startsWith(v) || String(x.name).toLowerCase().includes(lv)); if (hits.length === 1 || (v.length >= 4 && hits.length)) apply(inp); }, 600); });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#mq-go'); if (b) { const inp = document.getElementById('q-mq'); if (inp) apply(inp); } });
  document.addEventListener('keydown', (e) => { if (e.target && e.target.id === 'q-mq' && e.key === 'Enter') apply(e.target); }); }
dash.draw('mq_hint', (el) => { const m = MQ.sel(); el.textContent = m ? (m.auto ? 'ยังไม่ได้เลือก · แสดง Matcode ที่ขายดีที่สุดของช่วงนี้ก่อน: ' : 'กำลังดู: ') + m.matcode + ' · ' + m.name : 'พิมพ์ Matcode หรือชื่อสินค้า แล้วกด Enter'; });
dash.draw('mq_plabel', (el) => { const I = mInfo(); el.textContent = I ? I.label : ''; });
const mqPrev = () => { const I = mInfo(); if (!I || I.pd === 'ytd') return null; const P = SA.period(I.pd, I.wk); return P && P.pf ? { from: P.pf, to: P.pt, ps: I.pd === 'mtd' ? 'LMTD' : I.pd === 'week' ? 'W' + (I.wk - 1) : 'Same Day LW', pct: I.pd === 'mtd' ? '%MoM' : I.pd === 'week' ? '%WoW' : '%vs LW', plabel: P.plabel } : null; };
const mqShops = () => { const m = MQ.sel(), I = mInfo(); if (!m || !I) return null; const r = MQ.rows(m, I.from, I.to); const PV = mqPrev(); const pr = PV ? MQ.rows(m, PV.from, PV.to) : []; const sh = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
  const st = new Map(); for (const x of PC.rows('stock_by_shop') || []) if (String(x.matcode) === String(m.matcode)) st.set(String(x.shop), (st.get(String(x.shop)) || 0) + (+x.qty || 0));
  const by = new Map(); for (const x of r) { const k = String(x.shop); const a = by.get(k) || { shop: k, units: 0, net: 0, last: '', emps: new Set(), days: new Set() }; a.units += x.units; a.net += x.net; if (x.units > 0) { if (x.date > a.last) a.last = x.date; a.emps.add(x.emp); a.days.add(x.date); } by.set(k, a); }
  for (const x of pr) { const k = String(x.shop); const a = by.get(k) || { shop: k, units: 0, net: 0, last: '', emps: new Set(), days: new Set() }; a.pu = (a.pu || 0) + x.units; a.pn = (a.pn || 0) + x.net; by.set(k, a); }
  const tot = d3.sum([...by.values()], (a) => a.units) || 1; const N = PC.isNet(); const totN = d3.sum([...by.values()], (a) => a.net) || 1;
  return [...by.values()].filter((a) => a.units > 0 || (a.pu || 0) > 0).map((a) => { const s = sh.get(a.shop) || {}; const cv = N ? a.net : a.units, pv = N ? (a.pn || 0) : (a.pu || 0); return { pu: a.pu || 0, pn: Math.round(a.pn || 0), mom: PV && pv > 0 ? cv / pv - 1 : null, shop: a.shop, name: String(s.name || a.shop).replace(/^True (Shop|shop|Move Shop) /, ''), area: s.area || '-', units: a.units, net: Math.round(a.net), share: N ? a.net / totN : a.units / tot, last: a.last, emps: a.emps.size, days: a.days.size, stock: st.get(a.shop) || 0 }; })
    .sort((a, b) => (N ? b.net - a.net : b.units - a.units)).map((x, i) => ({ ...x, rank: i + 1 })); };
dash.draw('mq_take', (el) => { el.replaceChildren(); const m = MQ.sel(), I = mInfo(), r = mqShops(); if (!m || !I || !r) return; const B = (s) => { const b = document.createElement('b'); b.textContent = s; return b; };
  const p = PC.P(); const scope = (PC.rows('shops') || []).filter((s) => +s.stype_order < 90 && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(s.shop) === p.shop)).length;
  const stk = d3.sum((PC.rows('stock_by_shop') || []).filter((x) => String(x.matcode) === String(m.matcode)), (x) => +x.qty || 0);
  el.append(B(m.name), ' (' + m.matcode + ' · ' + (m.group || '') + (m.price ? ' · ฿' + PC.nf(m.price) : '') + (m.status === 'EOL' ? ' · EOL' : '') + ') · ' + I.label + ': ขายได้ ', B(PC.nf(d3.sum(r, (x) => x.units)) + ' ชิ้น'), ' Net ', B('฿' + PC.nf(d3.sum(r, (x) => x.net))), ' จาก ', B(PC.nf(r.length) + ' สาขา'), ' (จาก ' + PC.nf(scope) + ' สาขาที่เลือก)');
  if (r[0]) el.append(' · ขายมากสุด ', B(r[0].name + ' ' + PC.nf(r[0].units) + ' ชิ้น'));
  el.append(' · Stock คงเหลือทุกสาขา ', B(PC.nf(stk) + ' ชิ้น')); });
const mqCols = () => { const N = PC.isNet(), PV = mqPrev(); return [
    { f: 'rank', label: '#', num: true, fmt: PC.nf }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'units', label: 'QTY', num: true, fmt: PC.nf, bar: !N }, { f: 'net', label: 'Net Amount', num: true, fmt: PC.nf, bar: N }]
    .concat(PV ? [{ f: N ? 'pn' : 'pu', label: PV.ps + (N ? ' Net' : ' QTY'), num: true, fmt: PC.nf },
      { f: 'mom', label: PV.pct, num: true, pill: (d) => (d.mom == null ? ['mute', (N ? d.net : d.units) > 0 ? 'ใหม่' : '–'] : [d.mom >= 0 ? 'ok' : 'bad', (d.mom > 0 ? '+' : '') + Math.round(d.mom * 100) + '%']) }] : []); };
dash.draw('tb_mq_shop', (el) => { const r = mqShops(); const N = PC.isNet();
  PC.table(el, 'tb_mq_shop', r, { key: ['shop'], def: 'rank', dir: 1, limit: 500, last: (d) => !(d.units > 0), cols: [
    ...mqCols(),
    { f: 'share', label: '% สัดส่วน', num: true, fmt: PC.pf }, { f: 'days', label: 'วันที่ขายได้', num: true, fmt: PC.nf }, { f: 'last', label: 'ขายล่าสุด', fmt: PC.day }, { f: 'emps', label: 'พนักงานที่ขาย', num: true, fmt: PC.nf }, { f: 'stock', label: 'Stock ตอนนี้', num: true, fmt: PC.nf } ] }); });
if (!window.PC_MQCSV_BOUND) { window.PC_MQCSV_BOUND = true;
  document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('#mq-csv'))) return; const r = mqShops(), m = MQ.sel(), I = mInfo(); if (!r || !m || !I) return; const PV = mqPrev();
    const H = ['#', 'Shop Code', 'สาขา', 'Area', 'QTY ' + I.label, 'Net Amount ' + I.label].concat(PV ? [PV.ps + ' QTY', PV.ps + ' Net Amount', PV.pct + ' (QTY)', PV.pct + ' (Net)'] : []).concat(['% สัดส่วน', 'วันที่ขายได้', 'ขายล่าสุด', 'พนักงานที่ขาย', 'Stock ตอนนี้']);
    const pc = (c, p) => (p > 0 ? Math.round((c / p - 1) * 100) + '%' : c > 0 ? 'ใหม่' : '');
    const L = [['Matcode', m.matcode, m.name], ['ช่วง', I.label + (PV ? ' เทียบ ' + PV.ps + ' (' + PV.from + ' ถึง ' + PV.to + ')' : '')], [], H].concat(r.map((x) => [x.units > 0 ? x.rank : '', x.shop, x.name, x.area, x.units, x.net].concat(PV ? [x.pu, x.pn, pc(x.units, x.pu), pc(x.net, x.pn)] : []).concat([Math.round(x.share * 1000) / 10 + '%', x.days, x.last, x.emps, x.stock])));
    const csv = '\ufeff' + L.map((row) => row.map((v) => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'Matcode_' + m.matcode + '_' + I.pd + '_' + I.to + '.csv'; document.body.appendChild(a); a.click(); a.remove(); }); }
const mqWhen = () => { const m = MQ.sel(); if (!m) return null; const r = MQ.ytd(m); const I = mInfo(); if (!I) return null; const y0 = I.today.slice(0, 4) + '-01-01';
  const byD = d3.rollup(r, (a) => ({ units: d3.sum(a, (x) => x.units), net: d3.sum(a, (x) => x.net) }), (x) => x.date);
  const days = []; for (let d = y0; d <= I.today; d = SA.add(d, 1)) { const v = byD.get(d) || { units: 0, net: 0 }; days.push({ d, ...v, wd: new Date(d + 'T00:00:00Z').getUTCDay(), dom: +d.slice(8, 10), w: SA.isoW(d).w }); }
  const wk = [...d3.rollup(days, (a) => ({ units: d3.sum(a, (x) => x.units), net: d3.sum(a, (x) => x.net), n: a.length }), (x) => x.w).entries()].map(([w, v]) => ({ w, ...v })).sort((a, b) => a.w - b.w);
  const wd = [1, 2, 3, 4, 5, 6, 0].map((k) => { const a = days.filter((x) => x.wd === k); return { k, label: MQ.TH_WD[k], avg: a.length ? d3.sum(a, (x) => x.units) / a.length : 0, avgN: a.length ? d3.sum(a, (x) => x.net) / a.length : 0 }; });
  const md = [['ต้นเดือน (1–10)', 1, 10], ['กลางเดือน (11–20)', 11, 20], ['ปลายเดือน (21–สิ้นเดือน)', 21, 31]].map(([label, a, b]) => { const x = days.filter((d) => d.dom >= a && d.dom <= b); return { label, avg: x.length ? d3.sum(x, (d) => d.units) / x.length : 0, avgN: x.length ? d3.sum(x, (d) => d.net) / x.length : 0 }; });
  const mo = [...d3.rollup(days, (a) => [d3.sum(a, (x) => x.units), d3.sum(a, (x) => x.net)], (x) => x.d.slice(0, 7)).entries()].map(([k, v]) => [k, v[0], v[1]]);
  return { m, days, wk, wd, md, mo, tot: d3.sum(days, (x) => x.units) }; };
const mqTrend = () => { const m = MQ.sel(), I = mInfo(); if (!m || !I) return null; const pd = I.pd; const p = PC.P(); const shp = new Map((PC.rows('shops') || []).map((x) => [String(x.shop), x]));
  if (pd === 'today') { const h = PC.rows('sales_hourly'); if (!h) return null; const ok = (x) => { const s = shp.get(String(x.shop)); return s && String(x.matcode) === String(m.matcode) && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(x.shop) === p.shop); };
    const rows = h.filter(ok); const today = rows.filter((x) => x.date === I.today); const days = new Set(h.map((x) => x.date)).size || 1;
    const hrs = rows.map((x) => +x.hour); const lo = Math.min(9, ...hrs), hi = Math.max(21, ...hrs); const data = [];
    for (let k = lo; k <= hi; k++) { const a = today.filter((x) => +x.hour === k), b = rows.filter((x) => +x.hour === k); data.push({ k, units: d3.sum(a, (x) => +x.units), net: d3.sum(a, (x) => +x.net), au: d3.sum(b, (x) => +x.units) / days, an: d3.sum(b, (x) => +x.net) / days }); }
    return { pd, data, xf: (k) => k + ':00', tipf: (k) => k + ':00–' + (k + 1) + ':00 น.', days }; }
  const r = MQ.ytd(m); let keyf, xf, tipf, sel = null;
  if (pd === 'week') { keyf = (x) => SA.isoW(x.date).w; xf = (w) => 'W' + w; tipf = (w) => 'Week ' + w; sel = I.wk; }
  else if (pd === 'mtd') { const mo = I.today.slice(0, 7); keyf = (x) => (x.date.slice(0, 7) === mo ? x.date : null); xf = (d) => String(+d.slice(8, 10)); tipf = (d) => PC.day(d); }
  else { keyf = (x) => x.date.slice(0, 7); xf = (d) => PC.mon(d).split(' ')[0]; tipf = (d) => PC.mon(d); }
  const by = new Map(); for (const x of r) { const k = keyf(x); if (k == null) continue; const a = by.get(k) || { k, units: 0, net: 0 }; a.units += x.units; a.net += x.net; by.set(k, a); }
  let keys; if (pd === 'mtd') { keys = []; for (let d = I.today.slice(0, 8) + '01'; d <= I.today; d = SA.add(d, 1)) keys.push(d); } else if (pd === 'week') { keys = []; for (let w = 1; w <= I.cur.w; w++) keys.push(w); } else { keys = []; for (let mm = 1; mm <= +I.today.slice(5, 7); mm++) keys.push(I.today.slice(0, 4) + '-' + String(mm).padStart(2, '0')); }
  return { pd, data: keys.map((k) => ({ k, units: (by.get(k) || {}).units || 0, net: Math.round((by.get(k) || {}).net || 0) })), xf, tipf, sel }; };
dash.draw('mq_wtitle', (el) => { const I = mInfo(); el.textContent = !I ? '' : I.pd === 'today' ? 'รายชั่วโมง วันนี้ (' + PC.day(I.today) + ')' : I.pd === 'week' ? 'รายสัปดาห์ (W1–W' + I.cur.w + ')' : I.pd === 'mtd' ? 'รายวัน ' + PC.mon(I.today.slice(0, 7)) : 'รายเดือน ' + (+I.today.slice(0, 4) + 543); });
dash.draw('c_mq_week', (el) => { const T = mqTrend(); if (!T || !T.data.length || !d3.sum(T.data, (x) => x.units + Math.abs(x.net))) { el.replaceChildren(); if (T) { const e = document.createElement('p'); e.className = 'pc-note'; e.textContent = T.pd === 'today' ? 'วันนี้ยังไม่มียอดขาย Matcode นี้ตาม Filter' : 'ยังไม่มียอดขายในช่วงนี้'; el.append(e); } return; }
  const N = PC.isNet(); const V = (x) => (N ? x.net : x.units); const best = T.sel != null ? T.sel : T.data.reduce((a, b) => (V(b) > V(a) ? b : a), T.data[0]).k;
  PC.vbar(el, T.data, { xk: 'k', xf: T.xf, tipf: T.tipf, hl: best, avg: d3.mean(T.data, V) }); });
dash.draw('mq_now', (el) => { el.replaceChildren(); const T = mqTrend(); if (!T || !T.data.length) return; const N = PC.isNet(); const V = (x) => (N ? x.net : x.units); const F = (v) => (N ? '฿' + PC.nf(Math.round(v)) : PC.nf(Math.round(v * 10) / 10) + ' ชิ้น');
  const B = (s) => { const b = document.createElement('b'); b.textContent = s; return b; }; const srt = T.data.slice().sort((a, b) => V(b) - V(a)).filter((x) => V(x) > 0);
  if (T.pd === 'today') { const av = T.data.slice().sort((a, b) => (N ? b.an - a.an : b.au - a.au)); const tot = d3.sum(T.data, V);
    el.append('วันนี้ขายแล้ว ', B(F(tot)));
    if (srt[0]) el.append(' · ช่วงเวลาที่ขายดีวันนี้ ', B(srt.slice(0, 2).map((x) => T.tipf(x.k) + ' (' + F(V(x)) + ')').join(', ')));
    if (av[0] && (N ? av[0].an : av[0].au) > 0) el.append(' · ช่วงเวลาที่ขายดีโดยเฉลี่ย ' + T.days + ' วันล่าสุด ', B(av.slice(0, 3).map((x) => x.k + ':00').join(', ') + ' น.'));
    el.append(' · แท่งเข้ม = ชั่วโมงที่ขายดีที่สุด'); return; }
  const tot = d3.sum(T.data, V), avg = d3.mean(T.data, V);
  if (T.pd === 'week') { const cur = T.data.find((x) => x.k === T.sel) || { units: 0, net: 0 }; const prv = T.data.find((x) => x.k === T.sel - 1);
    el.append('Week ' + T.sel + ' ขายได้ ', B(F(V(cur))), prv ? ' · W' + (T.sel - 1) + ' ' + F(V(prv)) : '', ' · ค่าเฉลี่ยต่อสัปดาห์ ', B(F(avg)));
    if (srt[0]) el.append(' · สัปดาห์ที่ขายดีที่สุด ', B('W' + srt[0].k + ' (' + F(V(srt[0])) + ')')); el.append(' · แท่งเข้ม = สัปดาห์ที่เลือก'); return; }
  if (T.pd === 'mtd') { el.append('เดือนนี้ขายได้ ', B(F(tot)), ' · เฉลี่ยต่อวัน ', B(F(avg)));
    if (srt.length) el.append(' · วันที่ขายดีที่สุด ', B(srt.slice(0, 3).map((x) => PC.day(x.k) + ' (' + F(V(x)) + ')').join(', '))); el.append(' · แท่งเข้ม = วันที่ขายดีที่สุด'); return; }
  el.append('ตั้งแต่ต้นปีขายได้ ', B(F(tot)), ' · เฉลี่ยต่อเดือน ', B(F(avg))); if (srt[0]) el.append(' · เดือนที่ขายดีที่สุด ', B(PC.mon(srt[0].k) + ' (' + F(V(srt[0])) + ')')); el.append(' · แท่งเข้ม = เดือนที่ขายดีที่สุด'); });
dash.draw('c_mq_wd', (el) => { const W = mqWhen(); if (!W || !W.tot) { el.replaceChildren(); return; } const N = PC.isNet(); const tot = d3.sum(W.wd, (x) => (N ? x.avgN : x.avg)) || 1;
  PC.hbar(el, W.wd.map((x) => ({ ...x, v: N ? x.avgN : x.avg, s: (N ? x.avgN : x.avg) / tot })), { label: 'label', value: 'v', sub: (d) => (N ? '฿' + PC.nf(Math.round(d.v)) : d3.format(',.1f')(d.v) + ' ชิ้น') }); });
dash.draw('c_mq_md', (el) => { const W = mqWhen(); if (!W || !W.tot) { el.replaceChildren(); return; } const N = PC.isNet();
  PC.hbar(el, W.md.map((x) => ({ ...x, v: N ? x.avgN : x.avg })), { label: 'label', value: 'v', sub: (d) => (N ? '฿' + PC.nf(Math.round(d.v)) : d3.format(',.1f')(d.v) + ' ชิ้น') }); });
dash.draw('mq_when', (el) => { el.replaceChildren(); const W = mqWhen(); if (!W) return; if (!W.tot) { el.textContent = 'ยังไม่มียอดขาย Matcode นี้ตั้งแต่ต้นปีตาม Filter ที่เลือก'; return; }
  const B = (s) => { const b = document.createElement('b'); b.textContent = s; return b; }; const N = PC.isNet(); const V = (x) => (N ? x.net : x.units);
  const bw = W.wk.reduce((a, b) => (V(b) > V(a) ? b : a), W.wk[0]); const [wa, wb] = SA.wRange(+W.days[0].d.slice(0, 4), bw.w);
  const F = (v) => (N ? '฿' + PC.nf(Math.round(v)) : PC.nf(v) + ' ชิ้น'); const A = (x) => (N ? x.avgN : x.avg); const avgAll = d3.mean(W.wd, A) || 0; const wdS = W.wd.slice().sort((a, b) => A(b) - A(a)); const mdS = W.md.slice().sort((a, b) => A(b) - A(a));
  const bm = W.mo.reduce((a, b) => ((N ? b[2] > a[2] : b[1] > a[1]) ? b : a), W.mo[0]); const top3 = W.days.slice().sort((a, b) => V(b) - V(a)).slice(0, 3).filter((x) => x.units > 0);
  const last4 = W.wk.slice(-5, -1), prev4 = W.wk.slice(-9, -5); const g = d3.sum(prev4, V) ? d3.sum(last4, V) / d3.sum(prev4, V) - 1 : null;
  el.append('สัปดาห์ที่ขายดีที่สุด ', B('Week ' + bw.w + ' (' + PC.day(wa) + ' – ' + PC.day(wb) + ') ' + F(V(bw))), ' · เดือนที่ขายดีสุด ', B(PC.mon(bm[0]) + ' ' + F(N ? bm[2] : bm[1])),
    ' · วันที่ขายดีในสัปดาห์ ', B(wdS[0].label + (avgAll ? ' (' + (A(wdS[0]) / avgAll - 1 >= 0 ? '+' : '') + PC.pf(A(wdS[0]) / avgAll - 1) + ' จากค่าเฉลี่ย)' : '')), ' รองลงมา ', B(wdS[1].label),
    ' · ช่วงของเดือนที่ขายดี ', B(mdS[0].label));
  if (top3.length) el.append(' · วันที่ขายได้มากที่สุด ', B(top3.map((x) => PC.day(x.d) + ' (' + F(V(x)) + ')').join(', ')));
  if (g != null) el.append(' · 4 สัปดาห์ล่าสุด (ไม่นับสัปดาห์นี้) เทียบ 4 สัปดาห์ก่อนหน้า ', B((g >= 0 ? '+' : '') + PC.pf(g))); });

/* ---------- Sale Analysis: below-average groups (people / product / shop) ---------- */
const BELOW = () => { const I = SA.info(); const en = PC.rows('enriched'), sh = PC.rows('shops'), mt = PC.rows('matcodes'); if (!I || !en || !sh || !mt) return null; const p = PC.P(); const N = PC.isNet(); const V = (u, n) => (N ? n : u);
  const S = new Map(sh.map((x) => [String(x.shop), x])); const M = new Map(mt.map((x) => [String(x.matcode), x]));
  const inGeo = (shop) => { const s = S.get(String(shop)); return s && +s.stype_order < 90 && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(shop) === p.shop); };
  const okG = (x) => p.group === 'ALL' || x.group === p.group;
  // ---- shops
  const shopC = new Map(); for (const x of en) if (x.date >= I.from && x.date <= I.to && okG(x) && inGeo(x.shop)) { const k = String(x.shop); shopC.set(k, (shopC.get(k) || 0) + V(x.units, x.net)); }
  const scope = sh.filter((s) => inGeo(s.shop)).map((s) => String(s.shop));
  let tg = null; const tr = PC.rows('targets'); if (tr && p.group === 'ALL') { tg = new Map(); const dim = (ds) => new Date(Date.UTC(+ds.slice(0, 4), +ds.slice(5, 7), 0)).getUTCDate(); const days = []; for (let d = I.from; d <= I.to; d = SA.add(d, 1)) days.push(d);
    const tm = new Map(tr.map((t) => [t.month + '|' + String(t.shop), V(+t.target_units || 0, +t.target_net || 0)])); for (const k of scope) { let v = 0; for (const d of days) v += (tm.get(d.slice(0, 7) + '|' + k) || 0) / dim(d); if (v > 0) tg.set(k, v); } }
  let shops; if (tg && tg.size) { const tc = d3.sum([...tg.keys()], (k) => shopC.get(k) || 0), tt = d3.sum([...tg.values()]); const avg = tt ? tc / tt : 0;
    const rows = [...tg.entries()].map(([k, t]) => { const c = shopC.get(k) || 0, s = S.get(k); return { key: k, name: String(s.name).replace(/^True (Shop|shop|Move Shop) /, ''), sub: s.area, c, t, r: c / t, rb: avg ? c / t / avg : null, gap: avg * t - c }; });
    shops = { mode: 'target', avg, avgTxt: '% Target รวม ' + PC.pf(avg), rows, below: rows.filter((x) => x.r < avg).sort((a, b) => b.gap - a.gap) }; }
  else { const rows = scope.map((k) => { const s = S.get(k); return { key: k, name: String(s.name).replace(/^True (Shop|shop|Move Shop) /, ''), sub: s.area, c: shopC.get(k) || 0 }; }); const avg = d3.mean(rows, (x) => x.c) || 0;
    rows.forEach((x) => { x.r = avg ? x.c / avg : null; x.gap = avg - x.c; }); shops = { mode: 'avg', avg, avgTxt: 'ค่าเฉลี่ยต่อสาขา ' + (N ? '฿' + PC.nf(Math.round(avg)) : d3.format(',.1f')(avg)), rows, below: rows.filter((x) => x.c < avg).sort((a, b) => b.gap - a.gap) }; }
  // ---- people
  const mp = PC.rows('manpower'); let people = null;
  if (mp) { const pc = new Map(); for (const x of en) if (x.date >= I.from && x.date <= I.to && okG(x)) { const k = String(x.emp); pc.set(k, (pc.get(k) || 0) + V(x.units, x.net)); }
    const all = mp.filter((m) => !m.leave && POS(m.role) && S.get(String(m.shop)) && +S.get(String(m.shop)).stype_order < 90).map((m) => { const s = S.get(String(m.shop)); return { key: String(m.emp), name: m.name, pos: POS(m.role), aff: /_OS$/.test(m.role || '') ? 'OS' : 'WW', shop: String(m.shop), sub: POS(m.role) + ' · ' + String(s.name).replace(/^True (Shop|shop|Move Shop) /, ''), area: s.area, doj: m.doj, c: pc.get(String(m.emp)) || 0 }; });
    const pa = d3.rollup(all, (v) => d3.mean(v, (x) => x.c), (x) => x.pos); const rows = all.filter((x) => inGeo(x.shop)); rows.forEach((x) => { const a = pa.get(x.pos) || 0; x.avg = a; x.r = a ? x.c / a : null; x.gap = a - x.c; x.tdays = x.doj ? SA.diff(x.doj, I.to) : null; });
    people = { rows, pa, below: rows.filter((x) => x.r != null && x.r < 1).sort((a, b) => b.gap - a.gap) }; }
  // ---- products
  let pf = I.pf, pt = I.pt, cf = I.from, ct = I.to, cmp = I.ps; if (!pf) { cf = SA.add(I.to, -27); pf = SA.add(I.to, -55); pt = SA.add(I.to, -28); cmp = '28 วันก่อนหน้า'; }
  const pm = new Map(); for (const x of en) { if (!okG(x) || !inGeo(x.shop)) continue; const cur = x.date >= cf && x.date <= ct, prv = x.date >= pf && x.date <= pt; if (!cur && !prv) continue; const k = String(x.matcode); const a = pm.get(k) || { c: 0, pv: 0, cu: 0, shops: new Set() }; if (cur) { a.c += V(x.units, x.net); a.cu += x.units; if (x.units > 0) a.shops.add(x.shop); } else a.pv += V(x.units, x.net); pm.set(k, a); }
  const stock = new Map(); for (const x of PC.rows('stock_by_shop') || []) if (inGeo(x.shop)) stock.set(String(x.matcode), (stock.get(String(x.matcode)) || 0) + (+x.qty || 0));
  const prow = [...pm.entries()].filter(([, a]) => a.pv > 0).map(([k, a]) => { const m = M.get(k) || {}; return { key: k, name: String(m.name || k).replace(/^TMH\d /, '').replace(/_VAS| MULTI/g, ''), group: m.group || 'อื่น ๆ', sub: (m.group || '') + (m.price ? ' · ฿' + PC.nf(m.price) : ''), c: a.c, pv: a.pv, cu: a.cu, g: a.c / a.pv - 1, shops: a.shops.size, stock: stock.get(k) || 0 }; });
  const gAvg = d3.sum(prow, (x) => x.pv) ? d3.sum(prow, (x) => x.c) / d3.sum(prow, (x) => x.pv) - 1 : 0; prow.forEach((x) => { x.r = (1 + x.g) / (1 + gAvg); x.gap = x.pv * (1 + gAvg) - x.c; });
  const products = { gAvg, cmp, curTxt: I.pf ? I.cs : '28 วันล่าสุด', rows: prow, below: prow.filter((x) => x.g < gAvg).sort((a, b) => b.gap - a.gap) };
  return { I, N, shops, people, products }; };
dash.draw('sa_below', (el) => { el.replaceChildren(); const B = BELOW(); if (!B) return; const N = B.N; const F = (v) => (N ? '฿' + PC.nf(Math.round(v)) : PC.nf(Math.round(v * 10) / 10) + ' ชิ้น');
  const E = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const box = (title, sub, big, tot, gapSum, ins, list, valTxt) => { const b = E('div', 'pc-bbox'); const h = E('h4'); h.append(title, E('span', '', sub)); b.append(h);
    const bg = E('div', 'big', PC.nf(big)); bg.append(E('small', '', ' จาก ' + PC.nf(tot) + ' (' + PC.pf(big / Math.max(1, tot)) + ') · ส่วนที่ขาดรวม ' + F(gapSum))); b.append(bg);
    const ul = E('ul', 'ins'); for (const it of ins) { const li = E('li'); for (const part of it) li.append(typeof part === 'string' ? part : E('b', '', part[0])); ul.append(li); } b.append(ul);
    const rk = E('div', 'pc-rank'); list.slice(0, 8).forEach((x, i) => { const row = E('div', 'pc-rrow'); const l = E('span', 'l'); l.append(E('span', 'nm', x.name), E('span', 'sb', x.sub)); l.title = x.name + ' · ' + x.sub;
      const tb = E('span', 't'); const f = E('span', 'f'); const rb = x.rb != null ? x.rb : x.r; f.style.width = Math.max(2, Math.min(100, ((rb || 0) / 1.5) * 100)) + '%'; f.style.background = rkCol(rb); const m = E('span', 'm'); m.style.left = (1 / 1.5) * 100 + '%'; tb.append(f, m);
      const v = E('span', 'v'); v.append(E('b', '', valTxt(x))); row.title = x.name + ' · ' + valTxt(x) + ' · ขาด ' + F(x.gap); row.append(E('span', 'n', String(i + 1)), l, tb, v); rk.append(row); }); b.append(rk); return b; };
  const top = (arr, kf, n) => [...d3.rollup(arr, (v) => v.length, kf).entries()].sort((a, b) => b[1] - a[1]).slice(0, n || 3);
  // people
  const P = B.people; if (P) { const bl = P.below; const ns = bl.filter((x) => !x.c).length; const ins = [];
    ins.push(['ไม่มียอดเลย (No Sale) ', [PC.nf(ns) + ' คน'], ' · มียอดแต่ต่ำกว่าค่าเฉลี่ย ', [PC.nf(bl.length - ns) + ' คน']]);
    const byPos = top(bl, (x) => x.pos, 4); ins.push(['ตามตำแหน่ง: ', ...byPos.flatMap(([k, n], i) => [(i ? ' · ' : ''), [k + ' ' + n + ' (' + PC.pf(n / Math.max(1, P.rows.filter((x) => x.pos === k).length)) + ')']])]);
    ins.push(['อายุงานไม่ถึง 3 เดือน ', [PC.nf(bl.filter((x) => x.tdays != null && x.tdays <= 90).length) + ' คน']]);
    const ar = top(bl, (x) => x.area, 2); ins.push(['Area ที่มีมากสุด: ', ...ar.flatMap(([k, n], i) => [(i ? ' · ' : ''), [k.replace(/^UPC - /, '') + ' ' + n + ' คน']])]);
    ins.push(['รายชื่อด้านล่าง = คนที่มียอดแต่ขาดจากค่าเฉลี่ยมากสุด (คน No Sale ดูได้ที่แท็บพนักงาน)']); el.append(box('คน (พนักงาน)', 'ยอดต่อคนต่ำกว่าค่าเฉลี่ย Retail ของตำแหน่งเดียวกัน', bl.length, P.rows.length, d3.sum(bl, (x) => x.gap), ins, bl.filter((x) => x.c > 0), (x) => PC.pf(x.r || 0))); }
  // products
  const Q = B.products; { const bl = Q.below; const ins = []; ins.push(['เทียบ ', [Q.curTxt + ' vs ' + Q.cmp], ' · การเติบโตรวม ', [(Q.gAvg >= 0 ? '+' : '') + PC.pf(Q.gAvg)]]);
    const dec = bl.filter((x) => x.g < 0); ins.push(['ยอดลดลงจริง ', [PC.nf(dec.length) + ' Matcode'], ' · โตแต่ช้ากว่าภาพรวม ', [PC.nf(bl.length - dec.length) + ' Matcode']]);
    const bg = [...d3.rollup(bl, (v) => d3.sum(v, (x) => x.gap), (x) => x.group).entries()].sort((a, b) => b[1] - a[1]).slice(0, 3); ins.push(['Type Sim ที่ขาดมากสุด: ', ...bg.flatMap(([k, v], i) => [(i ? ' · ' : ''), [k + ' ' + F(v)]])]);
    const lowStock = bl.filter((x) => x.stock < Math.max(5, x.cu)).slice(0, 3); if (lowStock.length) ins.push(['Stock เหลือน้อยกว่ายอดขายช่วงนี้ (อาจขายไม่ได้เพราะของไม่พอ): ', [lowStock.map((x) => x.name + ' (' + PC.nf(x.stock) + ')').join(', ')]]);
    el.append(box('ของ (Matcode)', 'เติบโตต่ำกว่าภาพรวม', bl.length, Q.rows.length, d3.sum(bl, (x) => Math.max(0, x.gap)), ins, bl.map((x) => ({ ...x, sub: x.sub + ' · ' + F(x.pv) + ' → ' + F(x.c) })), (x) => (x.g >= 0 ? '+' : '') + PC.pf(x.g))); }
  // shops
  const R = B.shops; { const bl = R.below; const ins = []; ins.push(['เกณฑ์: ', [R.avgTxt]]);
    const zero = bl.filter((x) => !x.c).length; if (zero) ins.push(['ยังไม่มียอดเลย ', [PC.nf(zero) + ' สาขา']]);
    const ar = top(bl, (x) => x.sub, 3); ins.push(['Area ที่มีสาขาต่ำกว่าค่าเฉลี่ยมากสุด: ', ...ar.flatMap(([k, n], i) => [(i ? ' · ' : ''), [k.replace(/^UPC - /, '') + ' ' + n]])]);
    if (P) { const nsSh = new Map(); for (const x of P.rows) if (!x.c) nsSh.set(x.shop, (nsSh.get(x.shop) || 0) + 1); const w = bl.filter((x) => nsSh.get(x.key)).length; ins.push(['มีพนักงาน No Sale อยู่ด้วย ', [PC.nf(w) + ' สาขา'], ' จาก ' + PC.nf(bl.length)]); }
    el.append(box('ร้าน (สาขา)', R.mode === 'target' ? '% Target ต่ำกว่าภาพรวม' : 'ยอดต่อสาขาต่ำกว่าค่าเฉลี่ย', bl.length, R.rows.length, d3.sum(bl, (x) => x.gap), ins, bl, (x) => (R.mode === 'target' ? PC.pf(x.r) : PC.pf(x.r || 0)))); }
});

/* ---------- Ranking Area: shops without sales + No Sale staff per area ---------- */
window.RKSUB = (() => { const memo = new Map(); return (area, win) => { const en = PC.rows('enriched'), sh = PC.rows('shops'), mp = PC.rows('manpower'); if (!en || !sh || !win || !win[0]) return '';
  const p = PC.P(); const k = win.join('|') + '|' + p.stype + '|' + en.length + '|' + (mp ? mp.length : 0); let M = memo.get(k);
  if (!M) { M = new Map(); const S = new Map(sh.filter((s) => +s.stype_order < 90 && (p.stype === 'ALL' || s.stype === p.stype)).map((s) => [String(s.shop), s])); const soldSh = new Set(), soldEmp = new Set();
    for (const x of en) if (x.date >= win[0] && x.date <= win[1] && x.units > 0) { soldSh.add(String(x.shop)); soldEmp.add(String(x.emp)); }
    for (const [c, s] of S) { const a = M.get(s.area) || { sh: 0, ns: 0, st: 0, nst: 0 }; a.sh++; if (!soldSh.has(c)) a.ns++; M.set(s.area, a); }
    for (const m of mp || []) { if (m.leave || !POS(m.role)) continue; const s = S.get(String(m.shop)); if (!s) continue; const a = M.get(s.area); if (!a) continue; a.st++; if (!soldEmp.has(String(m.emp))) a.nst++; }
    memo.clear(); memo.set(k, M); }
  const a = M.get(area); if (!a) return ''; return ' · ร้านยังไม่มียอด ' + a.ns + '/' + a.sh + (mp ? ' · พนง. No Sale ' + a.nst + '/' + a.st : ''); }; })();

/* ---------- Matcode lookup: shops with no sales of the Matcode in the last 8 weeks ---------- */
const MQ8 = () => { const m = mq8Sel(), en = PC.rows('enriched'), sh = PC.rows('shops'); if (!m || !en || !sh) return null; const p = PC.P();
  const to = en.reduce((a, x) => (x.date > a ? x.date : a), ''); const from = SA.add(to, -55); const mc = String(m.matcode);
  const S = sh.filter((s) => +s.stype_order < 90 && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(s.shop) === p.shop));
  const last = new Map(), u8 = new Map(); for (const x of en) { if (String(x.matcode) !== mc || x.units <= 0) continue; const k = String(x.shop); if (x.date > (last.get(k) || '')) last.set(k, x.date); if (x.date >= from) u8.set(k, (u8.get(k) || 0) + x.units); }
  const st = new Map(); for (const x of PC.rows('stock_by_shop') || []) if (String(x.matcode) === mc) st.set(String(x.shop), (st.get(String(x.shop)) || 0) + (+x.qty || 0));
  const all = S.map((s) => { const k = String(s.shop), l = last.get(k) || ''; return { shop: k, name: String(s.name).replace(/^True (Shop|shop|Move Shop) /, ''), area: s.area, stype: s.stype, stock: st.get(k) || 0, last: l, idle: l ? SA.diff(l, to) : null, u8: u8.get(k) || 0 }; });
  const none = all.filter((x) => !x.u8); return { m, to, from, all, none }; };
const mq8List = () => { const mt = PC.rows('matcodes'), en = PC.rows('enriched'); if (!mt || !en) return null; const st = new Map(); for (const x of PC.rows('stock_by_shop') || []) st.set(String(x.matcode), (st.get(String(x.matcode)) || 0) + (+x.qty || 0));
  const yr = en.reduce((a, x) => (x.date > a ? x.date : a), '').slice(0, 4);
  const sold = new Map(); for (const x of en) if (x.units > 0 && x.date.slice(0, 4) === yr) sold.set(String(x.matcode), (sold.get(String(x.matcode)) || 0) + x.units);
  return mt.filter((m) => !m.esim && /^SIM/i.test(String(m.group || '')) && (st.get(String(m.matcode)) || sold.get(String(m.matcode)))).map((m) => ({ ...m, stk: st.get(String(m.matcode)) || 0, ytdU: sold.get(String(m.matcode)) || 0 }))
    .sort((a, b) => String(a.group).localeCompare(String(b.group)) || (b.stk - a.stk) || String(a.name).localeCompare(String(b.name))); };
const mq8Sel = () => { const L = mq8List(); if (!L || !L.length) return null; const v = String(dash.params().mq8 || ''); let m = L.find((x) => String(x.matcode) === v);
  if (!m) { const q = MQ.sel(); m = (q && L.find((x) => String(x.matcode) === String(q.matcode))) || L.slice().sort((a, b) => b.stk - a.stk)[0]; } return m; };
dash.draw('f_mq8', (sel) => { const L = mq8List(); if (!L) return; const by = d3.group(L, (x) => x.group); sel.replaceChildren(...[...by].map(([g, a]) => { const og = document.createElement('optgroup'); og.label = g;
    og.append(...a.map((m) => new Option(m.matcode + ' · ' + String(m.name).replace(/^TMH\d /, '') + ' (Stock ' + PC.nf(m.stk) + ')', m.matcode))); return og; }));
  const m = mq8Sel(); if (m) sel.value = m.matcode; sel.onchange = () => dash.setParams({ mq8: sel.value }); });
const mq8Rows = () => { const R = MQ8(); return R ? R.none : null; };
dash.draw('mq8_sum', (el) => { const R = MQ8(); if (!R) { el.textContent = ''; return; } const ws = R.none.filter((x) => x.stock > 0), ns = R.none.length - ws.length;
  el.textContent = String(R.m.name).replace(/^TMH\d /, '') + ' · ช่วง ' + PC.day(R.from) + ' – ' + PC.day(R.to) + ' (8 สัปดาห์) · ไม่มียอดขาย ' + PC.nf(R.none.length) + ' จาก ' + PC.nf(R.all.length) + ' สาขา: มี Stock แต่ไม่มียอด ' + PC.nf(ws.length) + ' สาขา (ค้างรวม ' + PC.nf(d3.sum(ws, (x) => x.stock)) + ' ชิ้น) · ไม่มี Stock และไม่มียอด ' + PC.nf(ns) + ' สาขา · ขายได้ ' + PC.nf(R.all.length - R.none.length) + ' สาขา'; });
dash.draw('tb_mq8', (el) => PC.table(el, 'tb_mq8', mq8Rows(), { key: ['shop'], def: 'stock', limit: 500, cols: [
  { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'stype', label: 'ประเภทสาขา' }, { f: 'stock', label: 'Stock ตอนนี้', num: true, fmt: PC.nf, bar: true },
  { f: 'last', label: 'ขายครั้งล่าสุด (ปีนี้)', fmt: (v) => (v ? PC.day(v) : 'ไม่เคยขายปีนี้') }, { f: 'idle', label: 'ไม่มียอดมาแล้ว (วัน)', num: true, fmt: (v) => (v == null ? '–' : PC.nf(v)) } ] }));
if (!window.PC_MQ8_BOUND) { window.PC_MQ8_BOUND = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#mq8-csv'); if (!b) return; const R = MQ8(), r = mq8Rows(); if (!R || !r) return;
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [['Matcode', 'สินค้า', 'รหัสสาขา', 'สาขา', 'Area', 'ประเภทสาขา', 'Stock ตอนนี้', 'ขายครั้งล่าสุด (ปีนี้)', 'ไม่มียอดมาแล้ว (วัน)'].join(',')].concat(r.map((x) => ['="' + R.m.matcode + '"', esc(R.m.name), '="' + x.shop + '"', esc(x.name), esc(x.area), esc(x.stype), x.stock, x.last, x.idle ?? ''].join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'NoSale8W_' + R.m.matcode + '_' + R.to + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- Watch: export the Serial list (current list / status / search) as CSV ---------- */
if (!window.PC_WSER_BOUND) { window.PC_WSER_BOUND = true;
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('#wser-csv'); if (!b) return; let r = wRows(); if (!r) return;
    const sf = dash.params().wstatus || 'ALL'; r = PC.wSF ? PC.wSF(r, sf) : r;
    const q = ((document.getElementById('q-watch') || {}).value || '').trim().toLowerCase();
    if (q) r = r.filter((x) => [x.serial, x.shop_name, x.area, x.product, x.matcode, x.sold_shop_name, x.sold_emp_name, x.list].some((v) => v != null && String(v).toLowerCase().includes(q)));
    const ST = { in_stock: 'ยังไม่ขาย', sold: 'ขายแล้ว', not_found: 'ไม่พบใน Stock' };
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['สถานะ', 'เดือนหมดอายุ', 'วันหมดอายุ', 'Serial', 'Area', 'รหัสสาขา', 'สาขา', 'Matcode', 'สินค้า', 'ราคา (บาท)', 'วันในสต็อก', 'ที่เก็บ', 'วันที่ขาย', 'เวลาขาย', 'สาขาที่ขาย', 'รหัสพนักงาน', 'พนักงาน', 'Net Amount', 'Remark'];
    const ord = { in_stock: 0, not_found: 1, sold: 2 }; r = r.slice().sort((a, b) => (ord[a.status] - ord[b.status]) || String(a.expiry || '').localeCompare(String(b.expiry || '')) || String(a.serial).localeCompare(String(b.serial)));
    const lines = [head.join(',')].concat(r.map((x) => [ST[x.status] || x.status, esc(x.list), x.expiry || '', '="' + x.serial + '"', esc(x.area), x.shop ? '="' + x.shop + '"' : '', esc(x.shop_name), x.matcode ? '="' + x.matcode + '"' : '', esc(x.product), x.price ?? '', x.aging ?? '', esc(x.location),
      x.sold_date || '', x.sold_time || '', esc(x.sold_shop_name), x.sold_emp ? '="' + x.sold_emp + '"' : '', esc(x.sold_emp_name), x.sold_net ?? '', esc(x.remark || '')].join(',')));
    const l = wList(); const tag = l === 'ALL' ? 'ALL' : (r[0] && r[0].expiry ? r[0].expiry.slice(0, 7) : 'list');
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url;
    a.download = 'ExpiringSIM_' + tag + '_' + (sf === 'ALL' ? 'all' : sf) + '_' + String((r[0] && r[0].sales_asof) || '').slice(0, 10) + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- Watch: quick Serial lookup box in the toolbar (expiry date + status) ---------- */
const WLESC = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
(() => { const css = `.wlk{display:flex;flex-direction:column;gap:3px;margin-left:auto;width:250px;max-width:100%;flex:0 1 250px}
.wlk input{font:inherit;font-size:.8rem;padding:4px 8px;border:1px solid var(--color-border,#d6d3cc);border-radius:8px;background:var(--color-surface,#fff);color:inherit;width:100%;box-sizing:border-box}
.wlk-r{font-size:.72rem;line-height:1.3;min-height:1.2em;color:var(--color-muted,#6b6b6b)}
.wlk-r b{color:var(--color-text,inherit)} .wlk-r .ok{color:var(--color-ok,#1f8a4c)} .wlk-r .bad{color:var(--color-bad,#c0392b)} .wlk-r .warn{color:#b7791f}`;
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const dTH = (s) => (s ? +s.slice(8, 10) + ' ' + TH[+s.slice(5, 7) - 1] + ' ' + String(+s.slice(0, 4) + 543).slice(2) : '');
  const ST = { in_stock: ['ยังไม่ขาย', 'bad'], sold: ['ขายแล้ว', 'ok'], not_found: ['ไม่พบใน Stock', 'warn'] };
  const line = (x) => { const r = PC.rows('watch_serials') || []; const t = String((r[0] && r[0].sales_asof) || '').slice(0, 10); const dl = x.expiry && t ? SA.diff(t, x.expiry) : null; const s = ST[x.status] || [x.status, ''];
    return '<div><b>' + x.serial + '</b> · หมดอายุ <b>' + (x.expiry ? dTH(x.expiry) : (x.list || '–')) + '</b>' + (dl == null ? '' : dl < 0 ? ' <span class="bad">(เลยมา ' + -dl + ' วัน)</span>' : dl === 0 ? ' <span class="bad">(หมดอายุวันนี้)</span>' : ' (อีก ' + dl + ' วัน)')
      + ' · <span class="' + s[1] + '">' + s[0] + (x.status === 'sold' && x.sold_date ? ' ' + dTH(x.sold_date) : '') + '</span>'
      + '<br>' + WLESC(x.status === 'sold' ? (x.sold_shop_name || x.shop_name || '') : (x.shop_name || '')) + (x.matcode ? ' · ' + x.matcode : '') + (x.price ? ' · ' + PC.nf(x.price) + ' บ.' : '') + '</div>'; };
  const run = (inp, out) => { const q = inp.value.replace(/\D/g, ''); if (q.length < 6) { out.innerHTML = q ? 'พิมพ์อย่างน้อย 6 หลัก' : ''; return; }
    const r = PC.rows('watch_serials'); if (!r) { out.textContent = 'กำลังโหลดข้อมูล…'; return; }
    const hit = r.filter((x) => String(x.serial).endsWith(q) || String(x.serial) === q);
    out.innerHTML = !hit.length ? '<span class="warn">ไม่พบ Serial นี้ในรายการซิมใกล้หมดอายุ</span>' : hit.slice(0, 3).map(line).join('') + (hit.length > 3 ? '<div>…และอีก ' + (hit.length - 3) + ' รายการ (พิมพ์ให้ครบขึ้น)</div>' : ''); };
  const mount = () => { const b = document.getElementById('w-exp-ov'); if (!b || document.getElementById('wlk-q')) return;
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const w = document.createElement('div'); w.className = 'wlk';
    w.innerHTML = '<input id="wlk-q" type="search" inputmode="numeric" autocomplete="off" placeholder="ค้นวันหมดอายุจาก Serial" title="กรอก Serial เต็ม หรือ 6 หลักท้ายขึ้นไป" aria-label="ค้นหาวันหมดอายุจาก Serial"><div class="wlk-r" aria-live="polite"></div>';
    b.after(w); const inp = w.querySelector('input'), out = w.querySelector('.wlk-r'); inp.addEventListener('input', () => run(inp, out)); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); setTimeout(mount, 1500); })();

/* ---------- Ranking Area: daily %ACH strip inside each Region card ---------- */
const ZDAYS = (zone) => { const ad = PC.rows('area_day'); if (!ad) return []; const st = PC.P().stype, f = rkF();
  return ad.filter((z) => z.stype === st && z.area === zone).sort((a, b) => a.date.localeCompare(b.date)).map((z) => ({ date: z.date, v: z[f.d], t: z[f.tpd], a: z[f.ach] })); };
const ZSUM = (ds) => { const full = ds.slice(0, -1).length ? ds.slice(0, -1) : ds; const ok = full.filter((x) => x.a != null); const hit = ok.filter((x) => x.a >= 1).length;
  const avg = ok.length ? d3.mean(ok, (x) => x.a) : null; const best = ok.length ? ok.reduce((m, x) => (x.a > m.a ? x : m)) : null, worst = ok.length ? ok.reduce((m, x) => (x.a < m.a ? x : m)) : null; return { n: ok.length, hit, avg, best, worst }; };
(() => { const st = document.createElement('style'); st.textContent = `.zd{margin:-2px 0 2px;font-size:11.5px;line-height:1.5;color:var(--color-fg-muted);font-variant-numeric:tabular-nums}
.zd b{font-weight:600} .zd .zp{white-space:nowrap} .zd .zp.last{opacity:.6}`; document.head.append(st); })();
window.ZDAY = (c, zone) => { const ds = ZDAYS(zone); if (!ds.length) return; const S = ZSUM(ds); const w = document.createElement('div'); w.className = 'zd';
  w.title = '%ACH วันนี้ = ยอดของวันที่เลือกใน Daily Ranking ÷ Target ต่อวัน · วันล่าสุดอาจยังไม่ครบวัน';
  const d = rDate(); const x = ds.find((z) => z.date === d) || ds[ds.length - 1];
  w.innerHTML = '%ACH วันนี้ (' + PC.day(x.date) + ') <b style="color:' + rkCol(x.a) + '">' + (x.a == null ? '–' : PC.pf(x.a)) + '</b> · ' + PC.mfmt(x.v) + ' / Target ต่อวัน ' + PC.mfmt(x.t);
  const big = c.children[1]; if (big) big.after(w); else c.append(w); };

/* ---------- สาขา tab: shops with no sale this month (MTD, independent of the tab's period) (+ CSV) ---------- */
const nsInfo = () => SA.period('mtd');
const nsHasT = () => { const I = nsInfo(); const m = I ? I.to.slice(0, 7) : ''; return new Set((PC.rows('targets') || []).filter((t) => t.month === m && ((+t.target_units || 0) > 0 || (+t.target_net || 0) > 0)).map((t) => String(t.shop))); };
const nsScope = () => { const p = PC.P(), T = nsHasT(); return (PC.rows('shops') || []).filter((s) => +s.stype_order < 90 && T.has(String(s.shop)) && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(s.shop) === p.shop)); };
dash.draw('sh_label3', (el) => { const I = nsInfo(); el.textContent = I ? I.label : ''; });
const shNS = () => { const r = PC.rows('enriched'), I = nsInfo(), shops = PC.rows('shops'); if (!r || !I || !shops) return null; const p = PC.P(), N = PC.isNet();
  const scope = nsScope();
  const sold = new Set(), last = new Map(), prv = new Map();
  for (const x of r) { if (p.group !== 'ALL' && x.group !== p.group) continue; const k = String(x.shop);
    if (x.date >= I.from && x.date <= I.to && x.units > 0) sold.add(k);
    if (x.units > 0 && x.date <= I.to && (!last.has(k) || x.date > last.get(k))) last.set(k, x.date);
    if (I.pf && x.date >= I.pf && x.date <= I.pt) prv.set(k, (prv.get(k) || 0) + (N ? x.net : x.units)); }
  const tg = new Map(); if (p.group === 'ALL') { const dim = new Date(Date.UTC(+I.to.slice(0, 4), +I.to.slice(5, 7), 0)).getUTCDate(), nd = SA.diff(I.from, I.to) + 1;
    for (const t of PC.rows('targets') || []) if (t.month === I.to.slice(0, 7)) tg.set(String(t.shop), (N ? +t.target_net || 0 : +t.target_units || 0) / dim * nd); }
  const ag = new Map([...tg].map(([k, v]) => [k, { target: N ? Math.round(v) : Math.round(v * 10) / 10 }])); const stk = new Map(); for (const s of PC.rows('stock_by_shop') || []) stk.set(String(s.shop), (stk.get(String(s.shop)) || 0) + (+s.qty || 0));
  const mp = new Map(); for (const m of PC.rows('manpower') || []) { if (String(m.sales_role) !== '1' || String(m.leave || '').trim()) continue; mp.set(String(m.shop), (mp.get(String(m.shop)) || 0) + 1); }
  return scope.filter((s) => !sold.has(String(s.shop))).map((s) => { const k = String(s.shop), l = last.get(k) || null, a = ag.get(k) || {};
    return { shop: k, name: s.name, type: s.stype, area: s.area, last: l, gap: l ? SA.diff(l, I.to) : null, pv: prv.get(k) ?? 0, target: a.target ?? null, stock: stk.get(k) || 0, staff: mp.get(k) || 0 }; }); };
dash.draw('sh_ns_sum', (el) => { const r = shNS(), I = nsInfo(); if (!r || !I) { el.textContent = ''; return; } const p = PC.P(); const tot = nsScope().length;
  const never = r.filter((x) => !x.last).length, nost = r.filter((x) => !x.stock).length;
  el.textContent = 'ไม่มียอดขาย ' + PC.nf(r.length) + ' จาก ' + PC.nf(tot) + ' สาขาที่มี Target Prepay (' + I.label + ': ' + PC.day(I.from) + (I.to !== I.from ? ' – ' + PC.day(I.to) : '') + ')' + (p.group !== 'ALL' ? ' · กลุ่มซิม ' + p.group : '') + ' · ไม่เคยขายปีนี้ ' + PC.nf(never) + ' · Stock = 0: ' + PC.nf(nost) + ' สาขา'; });
dash.draw('tb_sh_ns', (el) => { const I = nsInfo(), N = PC.isNet(); const cd = el.closest('.pc-card'); if (cd && window.NSX_READY) NSX(cd);
  PC.table(el, 'tb_sh_ns', shNS(), { key: ['shop'], def: 'gap', limit: 2000, cols: [{ f: 'shop', label: 'รหัส' }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'type', label: 'ประเภทสาขา' }, { f: 'area', label: 'Area' },
    { f: 'last', label: 'ขายล่าสุด', fmt: (v) => (v ? PC.day(v) : 'ไม่เคยขายปีนี้') }, { f: 'gap', label: 'ไม่มียอดมาแล้ว (วัน)', num: true, fmt: PC.nf },
    ...(I && I.pf ? [{ f: 'pv', label: PC.mlabel() + ' ' + I.ps, num: true, fmt: (v) => PC.nf(Math.round(v)) }] : []), { f: 'target', label: 'Target ' + ((I && I.cs) || ''), num: true, fmt: PC.nf },
    { f: 'stock', label: 'Stock', num: true, pill: (d) => [d.stock ? 'mute' : 'bad', PC.nf(d.stock)] }, { f: 'staff', label: 'พนักงานขาย (Manpower)', num: true, fmt: PC.nf }] }); });
if (!window.PC_SHNS_BOUND) { window.PC_SHNS_BOUND = true;
  document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('#shns-csv'))) return; const r = shNS(), I = nsInfo(); if (!r || !I) return; const N = PC.isNet();
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['รหัสสาขา', 'สาขา', 'ประเภทสาขา', 'Area', 'ช่วงเวลา', 'ขายล่าสุด', 'ไม่มียอดมาแล้ว (วัน)', ...(I.pf ? [(N ? 'Net Amount ' : 'QTY ') + I.ps] : []), 'Target ' + (I.cs || ''), 'Stock', 'พนักงานขาย (Manpower)'];
    const rows = r.slice().sort((a, b) => (b.gap ?? -1) - (a.gap ?? -1) || String(a.area).localeCompare(String(b.area)));
    const lines = [head.join(',')].concat(rows.map((d) => ['="' + d.shop + '"', esc(d.name), esc(d.type), esc(d.area), esc(I.label + ' ' + I.from + (I.to !== I.from ? ' - ' + I.to : '')), d.last || 'ไม่เคยขายปีนี้', d.gap ?? '', ...(I.pf ? [Math.round(d.pv)] : []), d.target ?? '', d.stock, d.staff].join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'NoSale_Shops_MTD_' + I.to + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- สาขา No Sale: summary cards by Region / Shop Type / Area (with shop names) ---------- */
(() => { const st = document.createElement('style'); st.textContent = `.nsx{display:grid;gap:10px}
.nsx .tys{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:var(--cds-font-size-caption);color:var(--color-fg-muted)}
.nsx .ty{display:inline-flex;gap:5px;align-items:center;border:1px solid var(--color-border-line);border-radius:999px;padding:2px 10px;color:var(--color-fg);background:var(--color-panel)} .nsx .ty b{font-weight:600}
.nsx .tg{flex:none;white-space:nowrap;display:inline-block;min-width:1.9em;text-align:center;font-size:10.5px;font-weight:600;border-radius:4px;padding:0 4px;margin-right:4px;color:#fff;vertical-align:1px}
.nsx .zs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:10px}
.nsx .zc{border:1px solid var(--color-border-line);border-top:4px solid var(--color-bad);border-radius:var(--cds-radius);padding:10px 12px;display:grid;gap:6px;align-content:start;min-width:0}
.nsx .zc.ok{border-top-color:var(--color-ok)} .nsx .zt{display:flex;justify-content:space-between;align-items:baseline;gap:8px} .nsx .zt b{font-size:1.05rem}
.nsx .zn{font-size:1.5rem;font-weight:600;color:var(--color-bad);font-variant-numeric:tabular-nums} .nsx .zn small{font-size:.8rem;font-weight:400;color:var(--color-fg-muted)}
.nsx .zty{font-size:11.5px;color:var(--color-fg-muted)}
.nsx details{border-top:1px solid var(--cds-chart-grid);padding-top:4px} .nsx summary{cursor:pointer;font-size:var(--cds-font-size-caption);font-weight:600;display:flex;justify-content:space-between;gap:6px}
.nsx summary span{color:var(--color-bad);font-weight:600;font-variant-numeric:tabular-nums}
.nsx ul{margin:4px 0 2px;padding:0;list-style:none;display:grid;gap:2px;font-size:12px;line-height:1.4} .nsx li{display:flex;gap:4px;align-items:baseline} .nsx li em{font-style:normal;color:var(--color-fg-muted);margin-left:auto;white-space:nowrap;font-size:11px}`; document.head.append(st); })();
const NSTY = { 'Matching Shop': ['M', '#3b6fd8'], 'Non Matching Shop': ['NM', '#7a7a7a'], 'Dtac Hall': ['DH', '#9b3fc4'], 'Dtac Coco': ['DC', '#c06b18'], 'Ten Ten Shop': ['TT', '#1f9a4a'] };
const nsTag = (t) => { const x = NSTY[t] || [String(t || '?').slice(0, 2), '#555']; return '<span class="tg" style="background:' + x[1] + '" title="' + WLESC(t) + '">' + x[0] + '</span>'; };
const NSX = (card) => { const r = shNS(); if (!r) return; let box = card.querySelector('.nsx'); if (!box) { box = document.createElement('div'); box.className = 'nsx'; card.querySelector('.pc-scroll').before(box);
    const t1 = card.querySelector('#shns-csv'); const top = t1 && t1.parentElement; if (top) { const pb = document.createElement('button'); pb.className = 'pc-export pc-csv'; pb.id = 'shns-png'; pb.type = 'button'; pb.textContent = '⬇ Export รูป (PNG)'; pb.title = 'ดาวน์โหลดรูปการ์ดสรุป Region / Shop Type / Area'; t1.replaceWith(pb);
      const bar = document.createElement('div'); bar.className = 'pc-tools nsbar'; bar.style.justifyContent = 'flex-end'; const lab = document.createElement('span'); lab.className = 'pc-note'; lab.textContent = 'รายละเอียดราย สาขา'; lab.style.marginRight = 'auto'; bar.append(lab, t1); card.querySelector('.pc-scroll').before(bar); } }
  const p = PC.P(); const all = nsScope();
  const ord = new Map((PC.rows('shops') || []).map((s) => [s.stype, +s.stype_order])); const types = [...new Set(all.map((s) => s.stype))].sort((a, b) => (ord.get(a) ?? 9) - (ord.get(b) ?? 9));
  const cnt = (arr, k) => d3.rollup(arr, (v) => v.length, (x) => x[k]);
  const tN = cnt(r, 'type'), tA = cnt(all, 'stype');
  let h = '<div class="tys"><b style="color:var(--color-fg)">Shop Type:</b>' + types.map((t) => '<span class="ty">' + nsTag(t) + WLESC(t) + ' <b style="color:' + ((tN.get(t) || 0) ? 'var(--color-bad)' : 'var(--color-ok)') + '">' + PC.nf(tN.get(t) || 0) + '</b>/' + PC.nf(tA.get(t) || 0) + '</span>').join('') + '</div><div class="zs">';
  const nm = (s) => String(s).replace(/^True Shop /, '');
  for (const z of window.PC_ZONES) { const za = all.filter((s) => PCzone(s.area) === z); if (!za.length) continue; const zr = r.filter((x) => PCzone(x.area) === z); const zt = cnt(zr, 'type');
    h += '<div class="zc' + (zr.length ? '' : ' ok') + '"><div class="zt"><b>' + z + '</b><span class="zn">' + PC.nf(zr.length) + '<small> / ' + PC.nf(za.length) + ' สาขา</small></span></div>'
      + '<div class="zty">' + (zr.length ? types.filter((t) => zt.get(t)).map((t) => nsTag(t) + PC.nf(zt.get(t))).join(' &nbsp;') : 'ทุกสาขามียอดขาย') + '</div>';
    const areas = [...new Set(za.map((s) => s.area))].sort(); for (const a of areas) { const ar = zr.filter((x) => x.area === a).sort((x, y) => (ord.get(x.type) ?? 9) - (ord.get(y.type) ?? 9) || (y.gap ?? 1e4) - (x.gap ?? 1e4)); if (!ar.length) continue;
      const tot = za.filter((s) => s.area === a).length;
      h += '<details' + (ar.length <= 6 ? ' open' : '') + '><summary>' + WLESC(a.replace(/^UPC - /, '')) + '<span>' + ar.length + '/' + tot + '</span></summary><ul>' + ar.map((x) => '<li>' + nsTag(x.type) + '<span>' + WLESC(nm(x.name)) + '</span><em>' + (x.last ? 'ขายล่าสุด ' + PC.day(x.last).replace(/ \d+$/, '') : 'ไม่เคยขายปีนี้') + '</em></li>').join('') + '</ul></details>'; }
    h += '</div>'; }
  box.innerHTML = h + '</div>'; };

window.NSX_READY = true;

/* ---------- สาขา No Sale: PNG of the summary cards ---------- */
const NSXP = async () => { try { await document.fonts.ready; } catch (e) {}
  const { C, rr, fit } = RKX; const r = shNS() || [], all = nsScope(), I = nsInfo(), p = PC.P();
  const FF = getComputedStyle(document.body).fontFamily || 'sans-serif'; const F = (w, s) => w + ' ' + s + 'px ' + FF;
  const ord = new Map((PC.rows('shops') || []).map((s) => [s.stype, +s.stype_order])); const types = [...new Set(all.map((s) => s.stype))].sort((a, b) => (ord.get(a) ?? 9) - (ord.get(b) ?? 9));
  const nm = (s) => String(s).replace(/^True Shop /, '');
  const zones = window.PC_ZONES.filter((z) => all.some((s) => PCzone(s.area) === z)).map((z) => { const za = all.filter((s) => PCzone(s.area) === z), zr = r.filter((x) => PCzone(x.area) === z);
    const areas = [...new Set(za.map((s) => s.area))].sort().map((a) => ({ a, tot: za.filter((s) => s.area === a).length, rows: zr.filter((x) => x.area === a).sort((x, y) => (ord.get(x.type) ?? 9) - (ord.get(y.type) ?? 9) || (y.gap ?? 1e4) - (x.gap ?? 1e4)) })).filter((a) => a.rows.length);
    return { z, n: zr.length, tot: za.length, types: types.map((t) => [t, zr.filter((x) => x.type === t).length]).filter((x) => x[1]), areas }; });
  const W = 2000, P = 48, GAP = 28, RH = 30, AH = 46; const cw = (W - 2 * P - GAP * (zones.length - 1)) / Math.max(1, zones.length);
  const colH = (z) => 112 + z.areas.reduce((s, a) => s + AH + a.rows.length * RH + 10, 0) + 10; const ch = Math.max(160, ...zones.map(colH));
  const H = P + 150 + ch + P; const S = 2; const cv = document.createElement('canvas'); cv.width = W * S; cv.height = H * S; const g = cv.getContext('2d'); g.scale(S, S);
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  let y = P + 34; g.fillStyle = C.fg; g.font = F(700, 34); g.fillText('Prepay Dashboard · สาขา No Sale · ' + I.label, P, y);
  const ws = (PC.rows('watch_serials') || [])[0]; const sa = ws && ws.sales_asof ? String(ws.sales_asof) : '';
  g.font = F(400, 20); g.fillStyle = C.mu; g.textAlign = 'right'; g.fillText((sa && sa.slice(0, 10) === I.to ? 'อัปเดตถึง ' + PC.day(sa.slice(0, 10)) + ' ' + sa.slice(11, 16) + ' น.' : 'ข้อมูลถึง ' + PC.day(I.to)) + (p.area !== 'ALL' ? ' · ' + p.area : '') + (p.stype !== 'ALL' ? ' · ' + p.stype : ''), W - P, y); g.textAlign = 'left';
  y += 44; let x = P; const seg = (t, c, w, s) => { g.font = F(w || 400, s || 22); g.fillStyle = c || C.fg; g.fillText(t, x, y); x += g.measureText(t).width; };
  seg('ไม่มียอดขาย '); seg(PC.nf(r.length), C.bad, 700); seg(' จาก ' + PC.nf(all.length) + ' สาขาที่มี Target Prepay  (' + PC.day(I.from) + ' – ' + PC.day(I.to) + ')', C.mu);
  y += 40; x = P; seg('Shop Type: ', C.fg, 600, 19);
  const tagW = (t) => { g.font = F(700, 13); return g.measureText((NSTY[t] || ['?'])[0]).width + 12; };
  const tag = (t, tx, ty) => { const k = NSTY[t] || [String(t).slice(0, 2), '#555']; const w = tagW(t); g.fillStyle = k[1]; rr(g, tx, ty - 15, w, 20, 4); g.fill(); g.fillStyle = '#fff'; g.font = F(700, 13); g.fillText(k[0], tx + 6, ty); return w; };
  for (const t of types) { const n = r.filter((q) => q.type === t).length, tot = all.filter((s) => s.stype === t).length; x += tag(t, x, y) + 6; seg(t + ' ', C.fg, 400, 19); seg(String(n), n ? C.bad : C.ok, 700, 19); seg('/' + tot + '     ', C.mu, 400, 19); }
  y += 26; g.fillStyle = C.line; g.fillRect(P, y, W - 2 * P, 2); y += 22;
  zones.forEach((z, i) => { const x0 = P + i * (cw + GAP); g.fillStyle = C.bg; rr(g, x0, y, cw, ch, 10); g.fill(); g.strokeStyle = C.line; g.lineWidth = 2; g.stroke();
    g.save(); rr(g, x0, y, cw, ch, 10); g.clip(); g.fillStyle = z.n ? C.bad : C.ok; g.fillRect(x0, y, cw, 7); g.restore();
    g.fillStyle = C.fg; g.font = F(700, 28); g.fillText(z.z, x0 + 20, y + 50); g.textAlign = 'right'; g.font = F(400, 18); g.fillStyle = C.mu; const tt = ' / ' + PC.nf(z.tot) + ' สาขา'; g.fillText(tt, x0 + cw - 20, y + 50); const tw = g.measureText(tt).width;
    g.font = F(700, 36); g.fillStyle = z.n ? C.bad : C.ok; g.fillText(PC.nf(z.n), x0 + cw - 20 - tw, y + 52); g.textAlign = 'left';
    let tx = x0 + 20; const ty = y + 86; if (!z.types.length) { g.font = F(400, 16); g.fillStyle = C.ok; g.fillText('ทุกสาขามียอดขาย', tx, ty); }
    for (const [t, n] of z.types) { tx += tag(t, tx, ty) + 5; g.font = F(400, 16); g.fillStyle = C.mu; g.fillText(String(n), tx, ty); tx += g.measureText(String(n)).width + 14; }
    let yy = y + 112; for (const a of z.areas) { g.fillStyle = C.grid; g.fillRect(x0 + 20, yy, cw - 40, 1.5); yy += 30; g.font = F(600, 18); g.fillStyle = C.mu; g.fillText(a.a.replace(/^UPC - /, ''), x0 + 20, yy); g.textAlign = 'right'; g.fillStyle = C.bad; g.fillText(a.rows.length + '/' + a.tot, x0 + cw - 20, yy); g.textAlign = 'left'; yy += 16;
      for (const q of a.rows) { yy += RH; const w = tag(q.type, x0 + 20, yy - 4) + 8; g.font = F(400, 13.5); g.fillStyle = C.mu; g.textAlign = 'right'; const ls = q.last ? 'ขายล่าสุด ' + PC.day(q.last).replace(/ \d+$/, '') : 'ไม่เคยขายปีนี้'; g.fillText(ls, x0 + cw - 20, yy - 4); const lw = g.measureText(ls).width; g.textAlign = 'left';
        g.font = F(400, 17); g.fillStyle = C.fg; g.fillText(fit(g, nm(q.name), cw - 40 - w - lw - 14), x0 + 20 + w, yy - 4); } yy += 10; } });
  return { cv, name: 'NoSale_Shops_MTD_' + I.to + '.png' }; };
if (!window.PC_NSXP_BOUND) { window.PC_NSXP_BOUND = true;
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#shns-png'); if (!b) return; const t = b.textContent; b.disabled = true; b.textContent = 'กำลังสร้างรูป…';
    try { const { cv, name } = await NSXP(); RKX.show(cv, name); } catch (err) { console.error(err); } finally { b.disabled = false; b.textContent = t; } }); }

/* ---------- Stock table: Type Sim + ประเภทซิม + Matcode / ชื่อซิม columns, CSV export ---------- */
const stkRows = () => { const lv = dash.params().slevel || 'mat', sf = dash.params().sstatus || 'ALL'; let r = stRows(lv); if (!r) return null;
  if (sf !== 'ALL') r = r.filter((x) => (sf === 'risk' ? x.status === 'out' || x.status === 'low' : x.status === sf));
  const mm = new Map((PC.rows('matcodes') || []).map((m) => [String(m.matcode), m])); const rank = (s) => ST_ORDER.indexOf(s);
  return r.map((x) => { const m = lv === 'mat' ? mm.get(String(x.key)) || {} : {};
    return { ...x, sub: lv === 'group' ? null : lv === 'sub' ? x.key : (m.subgroup || m.group || '-'), mat: lv === 'mat' ? x.key : null, mname: lv === 'mat' ? (m.name || x.label) : null, price: lv === 'mat' ? (m.price ?? null) : null, srank: rank(x.status) * 1e6 + (x.cover_days ?? 1e5) }; }); };
dash.draw('tb_stock', (el) => { const lv = dash.params().slevel || 'mat';
  PC.table(el, 'tb_stock', stkRows(), { key: ['shop', 'level', 'key'], def: 'srank', dir: 1, q: 'stock', limit: 3000, cols: [
    { f: 'shop', label: 'รหัส' }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'group', label: 'Type Sim' },
    ...(lv !== 'group' ? [{ f: 'sub', label: 'ประเภทซิม' }] : []), ...(lv === 'mat' ? [{ f: 'mat', label: 'Matcode' }, { f: 'mname', label: 'ชื่อซิม', wrap: true }, { f: 'price', label: 'ราคา', num: true, fmt: PC.nf }] : []),
    { f: 'stock', label: 'Stock', num: true, fmt: PC.nf, bar: true }, { f: 'sold28', label: 'ขาย 28 วัน', num: true, fmt: PC.nf },
    { f: 'avg_week', label: 'เฉลี่ย/สัปดาห์', num: true, fmt: (v) => d3.format(',.1f')(v) }, { f: 'cover_wk', label: 'Cover (สัปดาห์)', num: true, fmt: wkTxt }, { f: 'trend', label: 'แนวโน้ม 7 วัน', num: true, pill: (d) => trendPill(d.trend) },
    { f: 'srank', label: 'สถานะ', num: true, pill: (d) => [ST[d.status][2], ST[d.status][0]] }, { f: 'need28', label: 'ควรเติม (ให้พอ 4 สัปดาห์)', num: true, fmt: (v) => (v ? PC.nf(v) : '–') } ] }); });
if (!window.PC_STK_BOUND) { window.PC_STK_BOUND = true;
  document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('#stk-csv'))) return; let r = stkRows(); if (!r) return; const lv = dash.params().slevel || 'mat';
    const q = ((document.getElementById('q-stock') || {}).value || '').trim().toLowerCase(); if (q) r = r.filter((d) => [d.shop, d.name, d.area, d.group, d.sub, d.mat, d.mname, d.label].some((v) => v != null && String(v).toLowerCase().includes(q)));
    r = r.slice().sort((a, b) => a.srank - b.srank);
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; const rs = r[0] || {};
    const head = ['รหัสสาขา', 'สาขา', 'Area', 'ประเภทสาขา', 'Type Sim', ...(lv !== 'group' ? ['ประเภทซิม'] : []), ...(lv === 'mat' ? ['Matcode', 'ชื่อซิม', 'ราคา'] : []), 'Stock', 'ขาย 28 วัน', 'ขาย 7 วัน', 'เฉลี่ย/สัปดาห์', 'Cover (สัปดาห์)', 'แนวโน้ม 7 วัน', 'สถานะ', 'ควรเติม (ให้พอ 4 สัปดาห์)'];
    const lines = [head.join(',')].concat(r.map((d) => ['="' + d.shop + '"', esc(d.name), esc(d.area), esc(d.stype), esc(d.group), ...(lv !== 'group' ? [esc(d.sub)] : []), ...(lv === 'mat' ? ['="' + d.mat + '"', esc(d.mname), d.price ?? ''] : []),
      d.stock, d.sold28, d.sold7, d.avg_week, d.cover_wk ?? '', d.trend == null ? '' : Math.round(d.trend * 1000) / 10 + '%', esc(ST[d.status][0]), d.need28 || ''].join(',')));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url;
    a.download = 'Stock_' + ({ group: 'TypeSim', sub: 'SimType', mat: 'Matcode' })[lv] + '_' + String(rs.to || '') + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- Stock transfer suggestions: CSV export ---------- */
(() => { const mount = () => { const c = document.getElementById('card-s-move'); if (!c || document.getElementById('mv-csv')) return; const n = c.querySelector('[data-draw="s_move_sum"]'); if (!n) return;
    const bar = document.createElement('div'); bar.className = 'pc-tools'; bar.style.alignItems = 'center'; n.replaceWith(bar); const b = document.createElement('button'); b.className = 'pc-export pc-csv'; b.id = 'mv-csv'; b.type = 'button'; b.textContent = '⬇ Export CSV'; bar.append(n, b); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount(); setTimeout(mount, 1500); })();
if (!window.PC_MV_BOUND) { window.PC_MV_BOUND = true;
  document.addEventListener('click', (e) => { if (!(e.target.closest && e.target.closest('#mv-csv'))) return; const r = moveRows(); if (!r) return;
    const mm = new Map((PC.rows('matcodes') || []).map((m) => [String(m.matcode), m])); const to = ((PC.rows('stock_cover') || [])[0] || {}).to || '';
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const head = ['Area', 'Matcode', 'ชื่อซิม', 'Type Sim', 'ประเภทซิม', 'รหัสสาขาต้นทาง', 'จากสาขา (Stock เกิน)', 'Stock ต้นทาง', 'Cover ต้นทาง (สัปดาห์)', 'รหัสสาขาปลายทาง', 'ไปสาขา (ขาด)', 'ความใกล้', 'Stock ปลายทาง', 'ปลายทางขาย/สัปดาห์', 'แนะนำโอน (ชิ้น)'];
    const rows = r.slice().sort((a, b) => String(a.area).localeCompare(String(b.area)) || b.qty - a.qty);
    const lines = [head.join(',')].concat(rows.map((d) => { const m = mm.get(String(d.key)) || {}; return [esc(d.area), '="' + d.key + '"', esc(m.name || d.label), esc(m.group), esc(m.subgroup || m.group), '="' + d.from + '"', esc(d.from_name), d.from_stock, d.from_cover >= 999 ? 'ไม่มียอดขาย' : d.from_cover, '="' + d.to + '"', esc(d.to_name), esc(d.near), d.to_stock, d.to_week, d.qty].join(','); }));
    const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = 'Stock_Transfer_' + to + '.csv'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }); }

/* ---------- Stock: out-of-stock by Matcode - since when, average sales before, 28-day history, lost sales (+ Excel) ---------- */
const OOS = () => { const r = PC.rows('enriched'), st = PC.rows('stock_by_shop'), shops = PC.rows('shops'), mt = PC.rows('matcodes'); if (!r || !st || !shops || !mt) return null;
  const p = PC.P(); const today = r.reduce((a, x) => (x.date > a ? x.date : a), ''); if (!today) return null;
  const add = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); const f60 = add(today, -59), h0 = add(today, -27);
  const SH = new Map(shops.filter((s) => +s.stype_order < 90 && PCin(s.area, p.area) && (p.stype === 'ALL' || s.stype === p.stype) && (p.shop === 'ALL' || String(s.shop) === p.shop)).map((s) => [String(s.shop), s]));
  const MM = new Map(mt.map((m) => [String(m.matcode), m])); const have = new Set(st.filter((x) => (+x.qty || 0) > 0).map((x) => x.shop + '|' + x.matcode));
  const LPR = PC.rows('stock_lastpos') || []; const F0 = LPR.find((x) => x.shop === '_first') || {}; const LP = new Map(LPR.map((x) => [x.shop + '|' + x.matcode, String(x.last_pos).slice(0, 10)])); const ZA = new Map(LPR.map((x) => [x.shop + '|' + x.matcode, x.zero_at ? String(x.zero_at).slice(0, 10) : '']));
  const byP = new Map(); for (const x of r) { const k = String(x.shop) + '|' + x.matcode; if (!SH.has(String(x.shop)) || (p.group !== 'ALL' && x.group !== p.group)) continue; let a = byP.get(k); if (!a) byP.set(k, a = new Map()); a.set(x.date, (a.get(x.date) || 0) + x.units); }
  const asof = String((st[0] || {}).asof || '').slice(0, 10); const out = [];
  for (const [k, days] of byP) { if (have.has(k)) continue; const [shop, mat] = k.split('|'); let ls = '', s60 = 0; for (const [d, u] of days) if (u > 0) { if (d > ls) ls = d; if (d >= f60) s60 += u; }
    if (!ls || s60 <= 0) continue; const lp = LP.get(k) || ''; const since = lp > ls ? lp : ls; const dOut = Math.max(0, SA.diff(since, today));
    const b0 = add(since, -28); let s28 = 0; for (const [d, u] of days) if (d > b0 && d <= since) s28 += u; const avg = s28 / 28;
    const hist = []; for (let i = 0; i < 28; i++) hist.push(days.get(add(h0, i)) || 0);
    const m = MM.get(mat) || {}, S = SH.get(shop); const lu = avg * dOut;
    const f0 = String(F0.last_pos || '').slice(0, 10); const chk = lp ? 'มี Stock ล่าสุด ' + PC.day(lp) + ' → หมด ณ ' + PC.day(ZA.get(k) || asof) : f0 ? 'ไม่มี Stock ทุกรอบตั้งแต่ ' + PC.day(f0) + ' (' + (F0.n || '') + ' รอบ)' : '';
    out.push({ chk, shop, name: S.name, area: S.area, stype: S.stype, matcode: mat, mname: m.name || mat, group: m.group || '-', price: m.price ?? null, last_sale: ls, last_pos: lp || null, since, days: dOut, avg, hist, h0,
      lost_u: Math.round(lu * 10) / 10, lost_b: m.price != null ? Math.round(lu * m.price) : null, asof }); }
  return out; };
const oosSel = () => { const r = OOS(); if (!r) return null; const v = String(dash.params().oos || ''); if (v === 'ALL' || r.some((x) => x.matcode === v)) return v;
  const by = d3.rollup(r, (a) => d3.sum(a, (x) => x.lost_b || 0), (x) => x.matcode); return [...by].sort((a, b) => b[1] - a[1])[0]?.[0] || 'ALL'; };
const oosRows = () => { const r = OOS(), v = oosSel(); return r ? (v === 'ALL' ? r : r.filter((x) => x.matcode === v)) : null; };
const SPK = '▁▂▃▄▅▆▇█'; const spark = (h) => { const mx = Math.max(1, ...h); return h.map((v) => (v ? SPK[Math.min(7, Math.ceil((v / mx) * 7))] : '·')).join(''); };
dash.draw('f_oos', (sel) => { const r = OOS(); if (!r) return; const by = d3.rollups(r, (a) => ({ n: a.length, b: d3.sum(a, (x) => x.lost_b || 0), name: a[0].mname }), (x) => x.matcode).sort((a, b) => b[1].b - a[1].b);
  sel.replaceChildren(new Option('ทุก Matcode (' + PC.nf(r.length) + ' สาขา×Matcode)', 'ALL'), ...by.map(([m, a]) => new Option(m + ' · ' + String(a.name).replace(/^TMH\d /, '') + ' — หมด ' + a.n + ' สาขา · เสียโอกาส ฿' + PC.nf(a.b), m)));
  sel.value = oosSel(); sel.onchange = () => dash.setParams({ oos: sel.value }); });
dash.draw('oos_sum', (el) => { const r = oosRows(); if (!r) { el.textContent = ''; return; } const lu = d3.sum(r, (x) => x.lost_u), lb = d3.sum(r, (x) => x.lost_b || 0), a = r[0] || {};
  el.textContent = r.length ? 'หมด ' + PC.nf(new Set(r.map((x) => x.shop)).size) + ' สาขา · หมดมาเฉลี่ย ' + d3.format(',.1f')(d3.mean(r, (x) => x.days)) + ' วัน · ยอดที่อาจเสียโอกาส ' + PC.nf(Math.round(lu)) + ' ชิ้น ≈ ฿' + PC.nf(lb) + ' · Stock ณ ' + PC.day(a.asof || a.since) + ' · นับเฉพาะสาขาที่เคยขาย Matcode นั้นใน 60 วันล่าสุด'
    : 'ไม่มีสาขาที่สินค้าหมด (เฉพาะสาขาที่เคยขายใน 60 วันล่าสุด) ตามตัวกรองนี้'; });
dash.draw('tb_oos', (el) => { const all = oosSel() === 'ALL';
  PC.table(el, 'tb_oos', oosRows(), { key: ['shop', 'matcode'], def: 'lost_b', limit: 2000, cols: [...(all ? [{ f: 'matcode', label: 'Matcode' }, { f: 'mname', label: 'ชื่อซิม', wrap: true }] : []),
    { f: 'shop', label: 'รหัส' }, { f: 'name', label: 'สาขา', wrap: true }, { f: 'area', label: 'Area' }, { f: 'last_sale', label: 'ขายล่าสุด', fmt: PC.day }, { f: 'since', label: 'หมดตั้งแต่ (ประมาณ)', fmt: PC.day }, { f: 'chk', label: 'ตรวจกับประวัติ Stock', wrap: true },
    { f: 'days', label: 'หมดมาแล้ว (วัน)', num: true, pill: (d) => [d.days >= 14 ? 'bad' : d.days >= 7 ? 'warn' : 'mute', PC.nf(d.days)] }, { f: 'avg', label: 'เฉลี่ยขาย/วัน (28 วันก่อนหมด)', num: true, fmt: (v) => d3.format(',.2f')(v) },
    { f: 'hist', label: 'ประวัติขาย 28 วัน', fmt: spark }, { f: 'lost_u', label: 'เสียโอกาส (ชิ้น)', num: true, fmt: (v) => d3.format(',.1f')(v) }, { f: 'lost_b', label: 'เสียโอกาส (บาท)', num: true, fmt: PC.nf, bar: true } ] }); });
if (!window.PC_OOS_BOUND) { window.PC_OOS_BOUND = true;
  const lib = () => (window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }));
  document.addEventListener('click', async (e) => { const b = e.target.closest && e.target.closest('#oos-xls'); if (!b) return; const r = oosRows(); if (!r || !r.length) return; const t = b.textContent; b.disabled = true; b.textContent = 'กำลังสร้างไฟล์…';
    try { await lib(); const h0 = r[0].h0; const dd = []; for (let i = 0; i < 28; i++) dd.push(new Date(Date.parse(h0 + 'T00:00:00Z') + i * 864e5).toISOString().slice(0, 10));
      const head = ['Matcode', 'ชื่อซิม', 'Type Sim', 'ราคา', 'รหัสสาขา', 'สาขา', 'Area', 'ประเภทสาขา', 'ขายล่าสุด', 'มี Stock ล่าสุด', 'หมดตั้งแต่ (ประมาณ)', 'ตรวจกับประวัติ Stock', 'หมดมาแล้ว (วัน)', 'เฉลี่ยขาย/วัน (28 วันก่อนหมด)', 'เสียโอกาส (ชิ้น)', 'เสียโอกาส (บาท)', ...dd.map((d) => 'ขาย ' + d.slice(5))];
      const rows = r.slice().sort((a, b) => (b.lost_b || 0) - (a.lost_b || 0)).map((x) => [x.matcode, x.mname, x.group, x.price, x.shop, x.name, x.area, x.stype, x.last_sale, x.last_pos || '', x.since, x.chk, x.days, Math.round(x.avg * 100) / 100, x.lost_u, x.lost_b, ...x.hist]);
      const by = d3.rollups(r, (a) => [a[0].mname, a[0].price, a.length, Math.round(d3.mean(a, (x) => x.days) * 10) / 10, Math.round(d3.sum(a, (x) => x.lost_u)), d3.sum(a, (x) => x.lost_b || 0)], (x) => x.matcode).sort((a, b) => b[1][5] - a[1][5]).map(([m, a]) => [m, ...a]);
      const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet([head, ...rows]); ws['!cols'] = head.map((h, i) => ({ wch: i < 2 || i === 5 ? 28 : i > 14 ? 7 : 12 })); ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
      XLSX.utils.book_append_sheet(wb, ws, 'สาขาที่ของหมด'); const w2 = XLSX.utils.aoa_to_sheet([['Matcode', 'ชื่อซิม', 'ราคา', 'สาขาที่หมด', 'หมดมาเฉลี่ย (วัน)', 'เสียโอกาส (ชิ้น)', 'เสียโอกาส (บาท)'], ...by]); w2['!cols'] = [{ wch: 12 }, { wch: 36 }, { wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 14 }]; XLSX.utils.book_append_sheet(wb, w2, 'สรุปราย Matcode');
      XLSX.writeFile(wb, 'OutOfStock_' + (oosSel() === 'ALL' ? 'All' : oosSel()) + '_' + r[0].asof + '.xlsx'); } catch (err) { console.error(err); alert('สร้างไฟล์ Excel ไม่สำเร็จ'); } finally { b.disabled = false; b.textContent = t; } }); }
