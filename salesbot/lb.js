/* บริการเสริม (สินเชื่อ 5 App / Trade in / Mobile Care / Extended W.) จากบอท LINE aeg work — Nami, 10 Dec 2026
 * ใช้ร่วมกัน 3 หน้า: /salesbot/ , /ln/ แท็บ "บริการเสริม (LINE)" , /ln/summary/ (การ์ดภาพรวม + แท็บ)
 * ข้อมูล: Apps Script ของบอท ?action=data&from&to (ชีต Reports: 1 แถว = พนักงาน × วัน × รอบ, ยอดสะสมของวัน)
 *   LBV.mount(el)  -> มุมมองเต็ม     LBV.cards(el) -> การ์ด 4 กลุ่ม (วันนี้ / เทียบเมื่อวาน / MTD)
 */
(function () {
  const API = 'https://script.google.com/macros/s/AKfycbzOsSI2eQgFE0BzaqnPl7yuSyZdhI1DruFeQ2Y08DfqW4WjupMRTz5RWfGStYyhBOB6/exec';
  const PAGE = 'https://fcaeg.github.io/prepay-dashboard/salesbot/';
  const REFRESH = 120000;
  const api = (() => { try { return new URLSearchParams(location.search).get('api') || API; } catch (e) { return API; } })();

  const nf = new Intl.NumberFormat('en-US');
  const N = v => nf.format(v || 0);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const addD = (d, n) => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const th = d => new Date(d + 'T00:00:00Z').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const shortShop = s => String(s || '').replace(/^True Shop\s*/i, '');

  // ---------- data
  const cache = {};
  async function load(from, to, force) {
    const k = from + '|' + to, c = cache[k];
    if (c && !force && Date.now() - c.at < REFRESH) return c.d;
    const r = await fetch(api + '?action=data&from=' + from + '&to=' + to, { cache: 'no-store' });
    const d = await r.json();
    if (!d.ok) throw new Error(d.error || 'ข้อมูลไม่ถูกต้อง');
    if (d.v !== 3) throw new Error('Apps Script ยังเป็นโค้ดเวอร์ชันเก่า — วางโค้ดใหม่แล้ว Deploy เวอร์ชันใหม่');
    cache[k] = { d, at: Date.now() };
    return d;
  }

  // per employee × day: cumulative at each round (carry forward), day total = last reported round
  function model(d) {
    const F = d.fields, RK = d.rounds.map(r => r.key), nF = F.length;
    const zero = () => new Array(nF).fill(0);
    const shops = new Map(), emps = new Map();
    d.roster.shops.forEach(s => {
      shops.set(s.c, { c: s.c, name: s.name, staff: s.staff.filter(x => x[3] !== 0).map(x => x[0]) });   // x[3] = 0: ลาออก / ลาคลอด
      s.staff.forEach(x => emps.set(x[0], { id: x[0], name: x[1], role: x[2], shop: s.c }));
    });
    const days = new Map();   // date -> Map(emp -> {r: {R14: row}})
    d.rows.forEach(x => {
      if (!days.has(x.d)) days.set(x.d, new Map());
      const m = days.get(x.d);
      if (!m.has(x.e)) m.set(x.e, {});
      m.get(x.e)[x.r] = x;
      if (!emps.has(x.e)) emps.set(x.e, { id: x.e, name: x.n, role: '', shop: x.s || ('?' + x.sn), unknown: true });
      const sc = emps.get(x.e).shop;
      if (!shops.has(sc)) shops.set(sc, { c: sc, name: x.sn || 'ไม่ระบุสาขา', staff: [], extra: true });
    });
    // emp/day -> {cum: {R14: arr, R17: arr, EOD: arr}, inc: {...}, total: arr, last: 'R17 17:05', sent: Set(round)}
    function empDay(date, id) {
      const rs = (days.get(date) || new Map()).get(id);
      if (!rs) return null;
      const cum = {}, inc = {}, sent = new Set();
      let prev = zero(), cur = zero(), last = '';
      RK.forEach(k => {
        if (rs[k]) { cur = rs[k].v.slice(); sent.add(k); last = k + ' ' + rs[k].t; }
        cum[k] = cur; inc[k] = cur.map((v, i) => v - prev[i]); prev = cur;
      });
      return { cum, inc, total: cur, last, sent, note: Object.values(rs).map(r => r.note).filter(Boolean)[0] || '' };
    }
    return { F, RK, rounds: d.rounds, groups: d.groups, shops, emps, days, empDay, zero };
  }
  const gsum = (M, arr) => { const o = {}; M.groups.forEach(g => o[g.key] = 0); M.F.forEach((f, i) => o[f.group] += arr[i] || 0); return o; };
  const add = (a, b) => a.map((v, i) => v + (b[i] || 0));

  // aggregate over a date list: per emp & shop totals; for one day also per-round increments + who sent
  function aggregate(M, dates) {
    const E = new Map(), S = new Map();
    M.shops.forEach(s => S.set(s.c, { ...s, total: M.zero(), inc: Object.fromEntries(M.RK.map(k => [k, M.zero()])), sent: Object.fromEntries(M.RK.map(k => [k, new Set()])), any: false, last: '' }));
    for (const date of dates) {
      const m = M.days.get(date); if (!m) continue;
      for (const id of m.keys()) {
        const ed = M.empDay(date, id), emp = M.emps.get(id), s = S.get(emp.shop);
        if (!E.has(id)) E.set(id, { ...emp, total: M.zero(), inc: Object.fromEntries(M.RK.map(k => [k, M.zero()])), sent: new Set(), last: '', days: 0 });
        const e = E.get(id);
        e.total = add(e.total, ed.total); e.days++; e.note = e.note || ed.note;
        M.RK.forEach(k => { e.inc[k] = add(e.inc[k], ed.inc[k]); s.inc[k] = add(s.inc[k], ed.inc[k]); if (ed.sent.has(k)) { e.sent.add(k); s.sent[k].add(id); } });
        const lastKey = date + ' ' + ed.last; if (lastKey > e.last) e.last = lastKey; if (lastKey > s.last) s.last = lastKey;
        s.total = add(s.total, ed.total); s.any = true;
      }
    }
    return { E, S };
  }
  const roundLab = (M, k) => (M.rounds.find(r => r.key === k) || {}).label || k;
  const lastLab = (M, s, one) => { if (!s) return '—'; const [d, k, t] = s.split(' '); return (one ? '' : th(d) + ' ') + 'รอบ ' + roundLab(M, k) + ' · ' + t; };

  // ---------- styles (use the host page's colours when it has them)
  const CSS = `
.lbv{--lb-panel:var(--panel,#fff);--lb-line:var(--line,#e3e0d8);--lb-muted:#1f1e1c;--lb-dim:#8a877f;--lb-fg:#111;--lb-bad:var(--bad,#c53b32);--lb-ok:var(--ok,#23864f);--lb-acc:var(--accent,#3a4fd6);--lb-acc2:var(--accent-soft,#e7eafb);color:var(--lb-fg);font-variant-numeric:tabular-nums}
.lbv *{box-sizing:border-box}
.lbv .lb-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}
.lbv .lb-seg{display:inline-flex;border:1px solid var(--lb-line);border-radius:8px;overflow:hidden;background:var(--lb-panel);flex-wrap:wrap}
.lbv .lb-seg button{font:inherit;font-size:15px;border:0;background:transparent;color:var(--lb-fg);padding:7px 14px;cursor:pointer;min-height:36px}
.lbv .lb-seg button+button{border-left:1px solid var(--lb-line)}
.lbv .lb-seg button.on{background:var(--lb-acc2);color:var(--lb-acc);font-weight:700}
.lbv input[type=date],.lbv input[type=search],.lbv .lb-btn{font:inherit;font-size:15px;border:1px solid var(--lb-line);background:var(--lb-panel);color:var(--lb-fg);border-radius:8px;padding:6px 12px;min-height:36px}
.lbv .lb-btn{cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}
.lbv .lb-sp{flex:1}
.lbv .lb-sub{color:var(--lb-muted);font-size:14.5px;margin:0 0 12px}
.lbv .lb-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:14px}
@media (max-width:760px){.lbv .lb-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.lbv .lb-card{background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:10px;padding:14px 16px;min-width:0}
.lbv .lb-card h3{margin:0;font-size:17px;font-weight:700;color:var(--lb-fg)}
.lbv .lb-big{font-size:38px;font-weight:800;line-height:1.15;margin-top:2px}
.lbv .lb-big small{font-size:15px;font-weight:600;color:var(--lb-fg);margin-left:6px}
.lbv .lb-kv{display:grid;grid-template-columns:1fr auto;gap:3px 10px;font-size:15.5px;margin-top:8px}
.lbv .lb-kv span:nth-child(odd){color:var(--lb-fg)} .lbv .lb-kv span:nth-child(even){text-align:right;font-weight:700}
.lbv .lb-sec{background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:10px;padding:16px 18px;margin-bottom:14px;min-width:0}
.lbv .lb-sec h2{font-size:18px;font-weight:700;margin:0 0 6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.lbv .lb-tw{overflow-x:auto;-webkit-overflow-scrolling:touch}
.lbv table{border-collapse:collapse;width:100%;font-size:15px;color:var(--lb-fg)}
.lbv th,.lbv td{padding:8px 9px;border-bottom:1px solid var(--lb-line);text-align:right;white-space:nowrap}
.lbv th{color:var(--lb-fg);font-weight:700;font-size:14.5px;background:var(--lb-panel);position:sticky;top:0}
.lbv th.l,.lbv td.l{text-align:left} .lbv td.m,.lbv span.m{color:var(--lb-dim)} .lbv tr.dim td{color:var(--lb-dim)}
.lbv th.g{border-left:1px solid var(--lb-line)} .lbv td.g{border-left:1px solid var(--lb-line)}
.lbv tfoot td{font-weight:700;border-top:2px solid var(--lb-line)}
.lbv .ok{color:var(--lb-ok);font-weight:700} .lbv .bad{color:var(--lb-bad);font-weight:700} .lbv .neg{color:var(--lb-bad)}
.lbv .lb-msg{padding:10px 12px;border:1px solid var(--lb-bad);border-radius:8px;background:var(--lb-panel);margin-bottom:12px;font-size:15px}
.lbv .lb-tag{display:inline-block;font-size:12.5px;padding:1px 6px;border-radius:6px;background:var(--lb-acc2);color:var(--lb-acc);margin-left:4px}
.lbv .lb-load{opacity:.5}
.lbv .lb-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.lbv .lb-shopf{position:relative}
.lbv .lb-shopf summary{list-style:none;cursor:pointer;font-weight:600}
.lbv .lb-shopf summary::-webkit-details-marker{display:none}
.lbv .lb-shopf[open] summary{border-color:var(--lb-acc);color:var(--lb-acc)}
.lbv .lb-pop{position:absolute;z-index:30;top:calc(100% + 4px);left:0;background:var(--lb-panel);border:1px solid var(--lb-line);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.14);padding:8px;min-width:280px;max-height:60vh;overflow:auto}
.lbv .lb-pop label{display:flex;gap:8px;align-items:center;padding:6px 8px;border-radius:6px;font-size:15px;cursor:pointer;white-space:nowrap}
.lbv .lb-pop label:hover{background:var(--lb-acc2)}
.lbv .lb-pop input{width:17px;height:17px}
.lbv .lb-pop .lb-pa{display:flex;gap:6px;padding:2px 4px 8px;border-bottom:1px solid var(--lb-line);margin-bottom:4px}
.lbv .lb-pop .lb-pa button{font:inherit;font-size:14px;border:1px solid var(--lb-line);background:var(--lb-panel);color:var(--lb-fg);border-radius:6px;padding:4px 10px;cursor:pointer}
`;
  function injectCSS() { if (document.getElementById('lbv-css')) return; const s = document.createElement('style'); s.id = 'lbv-css'; s.textContent = CSS; document.head.appendChild(s); }

  // ---------- full view
  function mount(el, opts) {
    injectCSS();
    if (el._lb) { el._lb.refresh(); return el._lb; }
    opts = opts || {};
    const SK = 'lbv-shops';   // เลือกสาขา (Nami 11 Dec 2026) — จำไว้ในเครื่อง
    let saved = []; try { saved = JSON.parse(localStorage.getItem(SK) || '[]'); } catch (e) {}
    const st = { per: 'today', date: '', g: 'loan', q: '', showMissing: true, d: null, sel: new Set(Array.isArray(saved) ? saved.map(String) : []), fKey: '' };
    el.classList.add('lbv');
    el.innerHTML = `<div class="lb-bar"><div class="lb-seg" data-k="per"><button data-v="today" class="on">วันนี้</button><button data-v="yest">เมื่อวาน</button><button data-v="mtd">MTD</button></div>
      <input type="date" aria-label="เลือกวันที่"><details class="lb-shopf"><summary class="lb-btn">🏬 สาขา: ทั้งหมด ▾</summary><div class="lb-pop"></div></details><button class="lb-btn" data-a="ref">↻ รีเฟรช</button><span class="lb-sp"></span>${opts.fullLink ? `<a class="lb-btn" href="${PAGE}" target="_blank" rel="noopener">เปิดหน้าเต็ม ↗</a>` : ''}</div>
      <div class="lb-err"></div><div class="lb-body"></div>`;
    const $ = s => el.querySelector(s), dateIn = $('input[type=date]');
    dateIn.max = today();
    function range() {
      const t = today();
      if (st.per === 'date' && st.date) return [st.date, st.date];
      if (st.per === 'yest') return [addD(t, -1), addD(t, -1)];
      if (st.per === 'mtd') return [t.slice(0, 8) + '01', t];
      return [t, t];
    }
    async function refresh(force) {
      const [f, t] = range();
      $('.lb-body').classList.add('lb-load');
      try { st.d = await load(f, t, force); $('.lb-err').innerHTML = ''; render(); }
      catch (e) { $('.lb-err').innerHTML = `<div class="lb-msg">โหลดข้อมูลจากบอทไม่สำเร็จ: ${esc(e.message)}</div>`; }
      $('.lb-body').classList.remove('lb-load');
    }
    function dates(d) { const out = []; for (let x = d.from; x <= d.to; x = addD(x, 1)) out.push(x); return out; }
    function render() {
      const d = st.d, M = model(d), one = d.from === d.to, A = aggregate(M, dates(d));
      const allShops = [...A.S.values()].filter(s => !s.extra || s.any);
      shopFilter(allShops);
      const inSel = c => !st.sel.size || st.sel.has(String(c));   // รหัสสาขาจากบอทเป็นตัวเลข แต่ค่าที่เลือกเป็นข้อความ
      const shops = allShops.filter(s => inSel(s.c));
      const G = M.groups, Fl = M.F, loanIdx = Fl.map((f, i) => f.group === 'loan' ? i : -1).filter(i => i >= 0);
      const totAll = shops.reduce((a, s) => add(a, s.total), M.zero()), gT = gsum(M, totAll);
      const lastRound = [...M.RK].reverse().find(k => shops.some(s => s.sent[k].size)) || M.RK[0];
      const expN = shops.reduce((a, s) => a + s.staff.length, 0);
      let h = `<p class="lb-sub">${st.sel.size ? `<b>เลือก ${shops.length} สาขา:</b> ${shops.map(s => esc(shortShop(s.name))).join(', ')} · ` : ''}ยอดสะสมที่สาขาส่งในกลุ่ม LINE (จำนวนเคส) · ${one ? th(d.from) : th(d.from) + ' – ' + th(d.to)} · ข้อมูล ณ ${d.generatedAt.slice(11, 16)} น. · รายชื่อพนักงานจาก Manpower ${esc(d.roster.asof || '')}</p>`;

      // tiles
      h += '<div class="lb-grid">' + G.map(g => {
        const idx = Fl.map((f, i) => f.group === g.key ? i : -1).filter(i => i >= 0);
        const rows = g.key === 'loan' ? idx.map(i => [Fl[i].label, totAll[i]]) : [];
        if (one) M.RK.forEach((k, j) => rows.push([j ? `ช่วง ${roundLab(M, M.RK[j - 1])}–${roundLab(M, k)}` : `ถึงรอบ ${roundLab(M, k)}`,
          (shops.reduce((a, s) => a + idx.reduce((b, i) => b + s.inc[k][i], 0), 0) >= 0 && j ? '+' : '') + N(shops.reduce((a, s) => a + idx.reduce((b, i) => b + s.inc[k][i], 0), 0))]));
        return `<div class="lb-card"><h3>${esc(g.label)}</h3><div class="lb-big">${N(gT[g.key])}<small>เคส</small></div>` +
          (rows.length ? `<div class="lb-kv">${rows.map(([a, b]) => `<span>${esc(a)}</span><span>${typeof b === 'number' ? N(b) : esc(b)}</span>`).join('')}</div>` : '') + '</div>';
      }).join('') + '</div>';

      // round status (one day)
      if (one) {
        h += `<div class="lb-sec"><h2>สถานะการส่งรายรอบ</h2><p class="lb-sub">✓ = ส่งครบทุกคน · ตัวเลข = คนที่ส่ง / คนในรายชื่อ · ไม่พิมพ์รอบ บอทนับตามเวลาส่ง: ${M.rounds.map((r, j) => (j === 0 ? `ก่อน ${r.until}` : j === M.rounds.length - 1 ? `ตั้งแต่ ${M.rounds[j - 1].until}` : `${M.rounds[j - 1].until}–${r.until}`) + ` = ${r.label}`).join(' · ')}</p><div class="lb-tw"><table>
          <thead><tr><th class="l">สาขา</th>${M.RK.map(k => `<th>รอบ ${esc(roundLab(M, k))}</th>`).join('')}<th>ส่งล่าสุด</th></tr></thead><tbody>` +
          shops.map(s => `<tr><td class="l">${esc(shortShop(s.name))}</td>${M.RK.map(k => {
            const n = s.staff.filter(id => s.sent[k].has(id)).length + (s.extra ? s.sent[k].size : 0), e = s.staff.length;
            return `<td>${!s.sent[k].size ? '<span class="bad">✕ ยังไม่ส่ง</span>' : e && s.staff.every(id => s.sent[k].has(id)) ? `<span class="ok">✓ ${n}/${e}</span>` : `<span>${n}/${e || '?'}</span>`}</td>`;
          }).join('')}<td class="m">${s.last ? lastLab(M, s.last, true) : '—'}</td></tr>`).join('') +
          `</tbody><tfoot><tr><td class="l">รวม</td>${M.RK.map(k => `<td>${shops.filter(s => s.sent[k].size).length}/${shops.length} สาขา · ${shops.reduce((a, s) => a + s.sent[k].size, 0)}/${expN} คน</td>`).join('')}<td></td></tr></tfoot></table></div></div>`;
      }

      // shop table (+ per-round for the selected group on one day)
      const head = `${Fl.map((f, i) => `<th${i === 0 ? ' class="g"' : ''} title="${esc(f.label)}">${esc(f.short)}</th>`).join('')}<th class="g">สินเชื่อรวม</th><th>TI</th><th>MC</th><th>EW</th>`;
      const cells = arr => { const g = gsum(M, arr); return Fl.map((f, i) => `<td${i === 0 ? ' class="g"' : ''}>${arr[i] ? N(arr[i]) : '<span class="m">0</span>'}</td>`).join('') + `<td class="g"><b>${N(g.loan)}</b></td><td><b>${N(g.ti)}</b></td><td><b>${N(g.mc)}</b></td><td><b>${N(g.ew)}</b></td>`; };
      h += `<div class="lb-sec"><h2>รายสาขา · ยอดสะสม${one ? 'วันนี้' : 'ช่วงนี้'}</h2><p class="lb-sub">สินเชื่อแยก 5 App: PN = Paynext Extra · SF+ · SG · UF = U-fund · SL = S-Leasing</p><div class="lb-tw"><table>
        <thead><tr><th class="l">สาขา</th>${head}</tr></thead><tbody>` +
        shops.slice().sort((a, b) => sumArr(b.total) - sumArr(a.total) || a.name.localeCompare(b.name)).map(s => `<tr${s.any ? '' : ' class="dim"'}><td class="l">${esc(shortShop(s.name))}${s.extra ? '<span class="lb-tag">ไม่อยู่ในรายชื่อ</span>' : ''}</td>${cells(s.total)}</tr>`).join('') +
        `</tbody><tfoot><tr><td class="l">รวม</td>${cells(totAll)}</tr></tfoot></table></div></div>`;

      if (one) {
        const gi = Fl.map((f, i) => (st.g === 'all' || f.group === st.g) ? i : -1).filter(i => i >= 0);
        const pick = arr => gi.reduce((a, i) => a + arr[i], 0);
        const sign = v => v < 0 ? `<span class="neg">${N(v)}</span>` : v ? (N(v)) : '<span class="m">0</span>';
        h += `<div class="lb-sec"><h2>ยอดระหว่างรอบ <span class="lb-seg" data-k="g">${G.map(g => `<button data-v="${g.key}" class="${st.g === g.key ? 'on' : ''}">${esc(g.label)}</button>`).join('')}<button data-v="all" class="${st.g === 'all' ? 'on' : ''}">รวมทุกบริการ</button></span></h2>
          <p class="lb-sub">ยอดของแต่ละช่วง = ยอดสะสมรอบนี้ − รอบก่อน (ค่าติดลบ = สาขาแก้ยอดลง)</p><div class="lb-tw"><table>
          <thead><tr><th class="l">สาขา</th>${M.RK.map((k, j) => `<th>${j ? esc(roundLab(M, M.RK[j - 1])) + '–' + esc(roundLab(M, k)) : 'ถึง ' + esc(roundLab(M, k))}</th>`).join('')}<th class="g">สะสมวันนี้</th></tr></thead><tbody>` +
          shops.map(s => `<tr${s.any ? '' : ' class="dim"'}><td class="l">${esc(shortShop(s.name))}</td>${M.RK.map(k => `<td>${sign(pick(s.inc[k]))}</td>`).join('')}<td class="g"><b>${N(pick(s.total))}</b></td></tr>`).join('') +
          `</tbody><tfoot><tr><td class="l">รวม</td>${M.RK.map(k => `<td>${N(shops.reduce((a, s) => a + pick(s.inc[k]), 0))}</td>`).join('')}<td class="g">${N(pick(totAll))}</td></tr></tfoot></table></div></div>`;
      }

      // staff table
      let emps = [...A.E.values()].filter(e => inSel(e.shop));
      if (one && st.showMissing) M.shops.forEach(s => { if (inSel(s.c)) s.staff.forEach(id => { if (!A.E.has(id)) emps.push({ ...M.emps.get(id), total: M.zero(), missing: true }); }); });
      const q = st.q.trim().toLowerCase();
      if (q) emps = emps.filter(e => (e.id + ' ' + e.name + ' ' + (M.shops.get(e.shop) || {}).name).toLowerCase().includes(q));
      emps.sort((a, b) => (a.missing - b.missing) || sumArr(b.total) - sumArr(a.total) || String(a.name).localeCompare(String(b.name), 'th'));
      h += `<div class="lb-sec"><h2>รายพนักงาน</h2><div class="lb-bar"><input type="search" placeholder="ค้นหารหัส / ชื่อ / สาขา" value="${esc(st.q)}">${one ? `<label style="font-size:13px;display:inline-flex;gap:6px;align-items:center"><input type="checkbox" data-a="miss" ${st.showMissing ? 'checked' : ''}> แสดงคนที่ยังไม่ส่ง</label>` : ''}</div><div class="lb-tw"><table>
        <thead><tr><th>#</th><th class="l">รหัส</th><th class="l">ชื่อ</th><th class="l">สาขา</th>${head}<th class="g">ส่งล่าสุด</th></tr></thead><tbody>` +
        (emps.length ? emps.map((e, i) => `<tr${e.missing ? ' class="dim"' : ''}><td>${e.missing ? '' : emps.filter(x => !x.missing).indexOf(e) + 1}</td><td class="l">${esc(e.id)}</td><td class="l">${esc(e.name)}${e.unknown ? '<span class="lb-tag">ไม่อยู่ในรายชื่อ</span>' : ''}</td><td class="l">${esc(shortShop((M.shops.get(e.shop) || {}).name))}</td>${cells(e.total)}<td class="g">${e.missing ? '<span class="bad">ยังไม่ส่ง</span>' : lastLab(M, e.last, one)}</td></tr>`).join('')
          : `<tr><td class="l m" colspan="${Fl.length + 10}">ยังไม่มีพนักงานส่งยอดในช่วงนี้</td></tr>`) + '</tbody></table></div></div>';

      // issues (ตามสาขาที่เลือก: จับจากชื่อสาขาหัวข้อความ)
      const selNames = shops.map(s => shortShop(s.name).toLowerCase());
      const issues = !st.sel.size ? d.issues : d.issues.filter(x => { const n = shortShop(x.shop).toLowerCase().trim(); return n && selNames.some(a => a.includes(n) || n.includes(a)); });
      if (issues.length) h += `<div class="lb-sec"><h2>ข้อความที่อ่านไม่ได้ / รหัสไม่ตรงรายชื่อ (${issues.length})</h2><p class="lb-sub">บอทไม่ตอบในกลุ่ม — ตามแก้กับสาขาแล้วให้ส่งใหม่ในรอบเดียวกัน</p><div class="lb-tw"><table>
        <thead><tr><th class="l">เวลา</th><th class="l">รอบ</th><th class="l">สาขา (หัวข้อความ)</th><th class="l">ข้อความ</th><th class="l">ปัญหา</th></tr></thead><tbody>` +
        issues.slice().reverse().map(x => `<tr><td class="l">${one ? '' : th(x.d) + ' '}${esc(x.t)}</td><td class="l">${esc(roundLab(M, x.r))}</td><td class="l">${esc(x.shop)}</td><td class="l" style="white-space:normal;min-width:220px">${esc(x.line)}</td><td class="l bad">${esc(x.why)}</td></tr>`).join('') + '</tbody></table></div></div>';

      $('.lb-body').innerHTML = h;
      const s = $('.lb-body input[type=search]');
      if (s) { s.oninput = () => { st.q = s.value; const pos = s.selectionStart; render(); const n = $('.lb-body input[type=search]'); n.focus(); n.setSelectionRange(pos, pos); }; }
    }
    function sumArr(a) { return a.reduce((x, y) => x + y, 0); }
    function saveSel() { try { localStorage.setItem(SK, JSON.stringify([...st.sel])); } catch (e) {} }
    // dropdown เลือกสาขา (เลือกได้หลายสาขา; ไม่ติ๊กเลย = ทุกสาขา)
    function shopFilter(list) {
      const known = new Set(list.map(s => String(s.c)));
      if (list.length) [...st.sel].forEach(c => { if (!known.has(c)) st.sel.delete(c); });
      const sum = $('.lb-shopf summary'), n = st.sel.size;
      sum.textContent = '🏬 สาขา: ' + (!n ? 'ทั้งหมด' : n === 1 ? shortShop((list.find(s => st.sel.has(String(s.c))) || {}).name) : n + ' สาขา') + ' ▾';
      const key = list.map(s => s.c).join('|');
      const pop = $('.lb-pop');
      if (key !== st.fKey) {
        st.fKey = key;
        pop.innerHTML = `<div class="lb-pa"><button type="button" data-f="all">ทุกสาขา</button><button type="button" data-f="close" style="margin-left:auto">ปิด ✕</button></div>` +
          list.slice().sort((a, b) => shortShop(a.name).localeCompare(shortShop(b.name))).map(s => `<label><input type="checkbox" value="${esc(s.c)}"> ${esc(shortShop(s.name))}</label>`).join('');
      }
      pop.querySelectorAll('input[type=checkbox]').forEach(x => x.checked = st.sel.has(x.value));
    }
    el.querySelector('.lb-pop').addEventListener('change', e => {
      const x = e.target; if (!x.matches('input[type=checkbox]')) return;
      if (x.checked) st.sel.add(x.value); else st.sel.delete(x.value);
      saveSel(); if (st.d) render();
    });
    el.querySelector('.lb-pop').addEventListener('click', e => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      if (b.dataset.f === 'all') { st.sel.clear(); saveSel(); if (st.d) render(); }
      else el.querySelector('.lb-shopf').open = false;
    });
    document.addEventListener('click', e => { const f = el.querySelector('.lb-shopf'); if (f && f.open && !f.contains(e.target)) f.open = false; });
    el.addEventListener('click', e => {
      const b = e.target.closest('.lb-seg button');
      if (b) {
        const k = b.parentElement.dataset.k;
        if (k === 'per') { st.per = b.dataset.v; dateIn.value = ''; el.querySelectorAll('[data-k=per] button').forEach(x => x.classList.toggle('on', x === b)); refresh(); }
        if (k === 'g') { st.g = b.dataset.v; render(); }
        return;
      }
      if (e.target.closest('[data-a=ref]')) refresh(true);
      if (e.target.matches('[data-a=miss]')) { st.showMissing = e.target.checked; render(); }
    });
    dateIn.addEventListener('change', () => { if (!dateIn.value) return; st.per = 'date'; st.date = dateIn.value; el.querySelectorAll('[data-k=per] button').forEach(x => x.classList.remove('on')); refresh(); });
    setInterval(() => { if (!document.hidden && el.offsetParent !== null && st.per !== 'yest' && range()[1] === today()) refresh(true); }, REFRESH);
    el._lb = { refresh };
    refresh();
    return el._lb;
  }

  // ---------- compact cards: today (cumulative) vs yesterday, MTD, latest round status
  async function cards(el, opts) {
    injectCSS(); opts = opts || {};
    el.classList.add('lbv');
    const t = today(), y = addD(t, -1), m1 = t.slice(0, 8) + '01', f = y < m1 ? y : m1;
    let d;
    try { d = await load(f, t); }
    catch (e) { el.innerHTML = `<p class="lb-sub">โหลดข้อมูลจากบอทไม่สำเร็จ: ${esc(e.message)}</p>`; return; }
    const M = model(d);
    const dayTot = date => { let a = M.zero(); const m = M.days.get(date); if (m) for (const id of m.keys()) a = add(a, M.empDay(date, id).total); return gsum(M, a); };
    const T = dayTot(t), Y = dayTot(y), MT = { loan: 0, ti: 0, mc: 0, ew: 0 };
    for (let x = m1; x <= t; x = addD(x, 1)) { const g = dayTot(x); Object.keys(MT).forEach(k => MT[k] += g[k] || 0); }
    const A = aggregate(M, [t]), shops = [...A.S.values()].filter(s => !s.extra);
    const lastRound = [...M.RK].reverse().find(k => shops.some(s => s.sent[k].size));
    const status = lastRound ? `วันนี้ส่งรอบ ${roundLab(M, lastRound)} แล้ว ${shops.filter(s => s.sent[lastRound].size).length}/${shops.length} สาขา` : 'วันนี้ยังไม่มีสาขาส่งยอด';
    el.innerHTML = `<div class="lb-cards">${M.groups.map(g => {
      const diff = T[g.key] - Y[g.key];
      return `<div class="card kpi lb-card" ${opts.onClick ? 'style="cursor:pointer"' : ''}><span class="k">${esc(g.label)} · วันนี้</span><span class="v">${N(T[g.key])}</span>` +
        `<span class="s">เมื่อวาน ${N(Y[g.key])} (${diff >= 0 ? '+' : ''}${N(diff)}) · MTD ${N(MT[g.key])} เคส</span></div>`;
    }).join('')}</div><p class="lb-sub" style="margin-top:8px">${esc(status)} · ยอดสะสมที่สาขาส่งในกลุ่ม LINE · ข้อมูล ณ ${d.generatedAt.slice(11, 16)} น.</p>`;
    if (opts.onClick) el.querySelectorAll('.lb-card').forEach(c => c.onclick = opts.onClick);
  }

  // ---------- สินเชื่อรายพนักงานจากบอท (Nami 11 Dec 2026: ใช้กับ Tracking เครื่อง 10,000–20,000 ใน /ln/)
  // คืนค่า { emp: {id: {n: รวมเคส, by: [ต่อ App], sent: วันที่ส่ง}}, apps: [ชื่อ App], at, from, to }
  async function loans(from, to, force) {
    const d = await load(from, to || today(), force), M = model(d);
    const li = M.F.map((f, i) => f.group === 'loan' ? i : -1).filter(i => i >= 0), emp = {};
    for (const [date, m] of M.days) for (const id of m.keys()) {
      const ed = M.empDay(date, id), o = emp[id] || (emp[id] = { n: 0, by: li.map(() => 0), sent: 0, day: {} });
      li.forEach((i, j) => { o.by[j] += ed.total[i] || 0; o.n += ed.total[i] || 0; o.day[date] = (o.day[date] || 0) + (ed.total[i] || 0); }); o.sent++;  // day: cases per date (Today column, Nami 11 Dec 2026)
    }
    return { emp, apps: li.map(i => M.F[i].label), at: d.generatedAt, from: d.from, to: d.to };
  }

  window.LBV = { mount, cards, loans };
})();
