/* app.js: giao diện Tem Nhãn. Phần tính toán nằm ở core.js và labels.js. MIT. */
(function () {
  'use strict';
  const C = window.TemNhanCore, L = window.TemLabels, M = window.Motion, X = window.XlsxLite, KEY = 'tem-nhan:v1';
  const $ = (id) => document.getElementById(id), icon = (n) => `<svg width="20" height="20" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  /** Tạo phần tử; chữ luôn đi qua textContent. */
  function h(tag, at, ...kids) { const e = document.createElement(tag); for (const k in at || {}) { const v = at[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'icon') e.innerHTML = icon(v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; }
  let S = load(), sel = null, pg = 0, zoom = 1, plan = null, openPanel = null, scale = 2.4, busy = false, printing = null, lastPos = new Map();
  const phone = () => window.innerWidth < 960, isRoll = () => S.paper.kind === 'roll';

  // ---------- Lưu ----------
  function load() { try { const t = localStorage.getItem(KEY); if (t) return C.restore(JSON.parse(t)); } catch (e) { /* bộ nhớ bị chặn hoặc hỏng: dùng dữ liệu mẫu */ } return C.sample(); }
  let saveT; function save() { clearTimeout(saveT); saveT = setTimeout(saveNow, 250); }
  function saveNow() { clearTimeout(saveT); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* vẫn dùng được, chỉ là không nhớ cho lần sau */ } }
  const snap = () => JSON.stringify(S);
  function back(was) { S = C.restore(JSON.parse(was)); sel = null; pg = 0; all(); }
  function toast(text, act, fn, ms) {
    const t = h('div', { class: 'toast' }, h('p', {}, text)), kill = () => { if (!t.isConnected) return; const a = M.run(t, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(8px)' }], { duration: 160, fill: 'forwards' }); a.finished.then(() => t.remove(), () => t.remove()); };
    if (act) t.append(h('button', { type: 'button', class: 'btn small', onclick: () => { fn(); t.remove(); } }, act)); t.append(h('button', { type: 'button', class: 'x', 'aria-label': 'Đóng thông báo', icon: 'x', onclick: kill }));
    while ($('toasts').children.length > 1) $('toasts').firstChild.remove(); $('toasts').append(t); M.run(t, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320 }); setTimeout(kill, ms || 9000);
  }
  function download(data, name, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }

  // ---------- Dựng tem, có nhớ kết quả ----------
  const cache = new Map();
  const labelOpts = (tpl) => ({ w: S.paper.lw, h: S.paper.lh, r: S.paper.r, tpl: tpl || S.tpl, type: S.type, mono: S.mono, shop: S.shop, dpi: isRoll() ? S.dpi : 0 });
  function ink(it, tpl) { const o = labelOpts(tpl), k = JSON.stringify([it.name, it.price, it.old, it.code, it.unit, it.note, it.kind, o]); let r = cache.get(k); if (!r) { if (cache.size > 8000) cache.clear(); r = L.render(it, o); cache.set(k, r); } return r; }
  const svgOf = (it, tpl) => L.wrapSvg(ink(it, tpl).svg, S.paper.lw, S.paper.lh, ' preserveAspectRatio="none" aria-hidden="true"');
  const serious = (r) => r.issues.filter((x) => x.level !== 'info');

  // ---------- Danh sách hàng ----------
  const rowH = () => (phone() ? 105 : 77);
  const COLS = [['name', 'Tên hàng', 'Tên hàng'], ['price', 'Giá bán', 'Giá bán'], ['unit', 'Đơn vị', 'Đơn vị'], ['qty', 'Số tem', '1'], ['code', 'Mã', 'Mã vạch'], ['old', 'Giá gốc', 'Giá gốc'], ['note', 'HSD, ghi chú', 'HSD, ghi chú']];
  const rowEls = new Map(); let range = [0, 0], extra = 0;
  const idx = (id) => S.items.findIndex((x) => x.id === id);
  function makeRow(it) {
    const row = h('div', { class: 'row', 'data-id': it.id, role: 'group' });
    for (const [f, label, ph] of COLS) {
      const inp = h('input', { class: 'c-' + f, 'data-f': f, placeholder: ph, autocomplete: 'off', spellcheck: 'false', maxlength: f === 'qty' ? 5 : C.LIMIT[f], inputmode: f === 'qty' ? 'numeric' : f === 'price' || f === 'old' ? 'text' : null, enterkeyhint: 'next' });
      const cell = h('label', { class: 'cell k-' + f }, h('span', { class: 'lab' }, label), inp);
      if (f === 'qty') { const wrap = h('div', { class: 'cell k-qty' }, h('button', { type: 'button', 'data-step': '-1', tabindex: '-1', 'aria-label': 'Bớt một tem', icon: 'minus' }), inp, h('button', { type: 'button', 'data-step': '1', tabindex: '-1', 'aria-label': 'Thêm một tem', icon: 'plus' })); row.append(wrap); } else row.append(cell);
    }
    row.append(h('div', { class: 'acts' }, h('button', { type: 'button', class: 'flag', 'data-flag': '1', hidden: true, icon: 'warn' }), h('button', { type: 'button', class: 'del', 'data-del': '1', 'aria-label': 'Xóa mặt hàng này', icon: 'bin' })), h('div', { class: 'tips', 'aria-live': 'polite' }));
    fillRow(row, it); return row;
  }
  function fillRow(row, it) { const n = idx(it.id) + 1; row.setAttribute('aria-label', 'Dòng ' + n); for (const [f, label] of COLS) { const i = row.querySelector(`[data-f=${f}]`); if (document.activeElement !== i) i.value = it[f]; i.setAttribute('aria-label', `${label}, dòng ${n}`); } markRow(row, it); }
  function markRow(row, it) {
    const r = C.isBlank(it) ? { issues: [], code: null } : ink(it), bad = serious(r), on = sel === it.id; row.classList.toggle('sel', on); row.classList.toggle('bad', bad.length > 0);
    const f = row.querySelector('.flag'); f.hidden = !bad.length; f.setAttribute('aria-label', bad.length ? `Xem ${bad.length} chỗ cần để ý` : ''); row.querySelector('[data-f=code]').setAttribute('aria-invalid', bad.some((x) => x.level === 'error'));
    const box = row.querySelector('.tips'); if (!on) { box.replaceChildren(); return; }
    const list = r.issues.map((x) => h('div', { class: 'tip ' + x.level }, h('i', { icon: x.level === 'info' ? 'ok' : 'warn' }), h('p', {}, x.msg), x.fixes.length ? h('div', { class: 'fixes' }, x.fixes.map((fx) => h('button', { type: 'button', class: 'btn small', onclick: () => fix(it.id, fx) }, fx.label))) : null));
    if (!C.isBlank(it) && r.code && !bad.length) list.push(h('div', { class: 'tip good' }, h('i', { icon: 'ok' }), h('p', {}, `${{ ean13: 'EAN-13', ean8: 'EAN-8', code128: 'Code 128', qr: 'QR' }[r.code.type]}, vạch mảnh nhất ${C.mm(r.code.module)} mm. Đủ rõ để quét.`), it.kind ? h('button', { type: 'button', class: 'btn small', onclick: () => fix(it.id, { do: 'auto' }) }, 'Dùng loại mã chung') : null));
    if (!it.code && it.name && S.type !== 'none') list.push(h('div', { class: 'tip' }, h('i', { icon: 'code' }), h('p', {}, 'Chưa có mã. Tem vẫn in được, chỉ không quét được.'), h('div', { class: 'fixes' }, h('button', { type: 'button', class: 'btn small', onclick: () => fix(it.id, { do: 'internal' }) }, 'Tạo mã nội bộ'))));
    box.replaceChildren(...list);
  }
  function fix(id, fx) {
    const it = S.items[idx(id)]; if (!it) return; const was = snap();
    if (fx.do === 'code') it.code = fx.value; else if (fx.do === 'internal') { it.code = C.internalCodes(S.items.map((x) => x.code), 1, S.prefix)[0]; it.kind = ''; } else it.kind = fx.do === 'auto' ? '' : fx.do;
    const row = rowEls.get(id); if (row) fillRow(row, it); changed(); toast(fx.do === 'code' || fx.do === 'internal' ? `Đã đổi mã thành ${it.code}.` : 'Đã đổi loại mã cho dòng này.', 'Hoàn tác', () => back(was));
  }
  function drawList(force) {
    const box = $('list'), H = rowH(), n = S.items.length, view = box.clientHeight || (phone() ? 600 : window.innerHeight - 250), top = Math.max(0, box.scrollTop);
    let a = Math.max(0, Math.floor(top / H) - 6), b = Math.min(n, Math.ceil((top + view) / H) + 6); if (!force && a === range[0] && b === range[1]) return; range = [a, b];
    const keep = new Set(), host = $('rows'); let prev = null;
    for (let i = a; i < b; i++) { const it = S.items[i]; keep.add(it.id); let r = rowEls.get(it.id); if (!r) { r = makeRow(it); rowEls.set(it.id, r); } else if (force) fillRow(r, it); const want = prev ? prev.nextSibling : host.firstChild; if (want !== r) host.insertBefore(r, want); prev = r; }
    for (const [id, r] of rowEls) if (!keep.has(id)) { if (id === sel && r.isConnected) extra = Math.max(0, r.offsetHeight - H); r.remove(); rowEls.delete(id); }
    const si = sel ? idx(sel) : -1; $('pad-top').style.height = a * H + (si >= 0 && si < a ? extra : 0) + 'px'; $('pad-bot').style.height = (n - b) * H + (si >= b ? extra : 0) + 'px';
  }
  function select(id, scroll) { if (sel === id && !scroll) return; const old = sel; sel = id; for (const x of [old, id]) { const r = rowEls.get(x), it = x && S.items[idx(x)]; if (r && it) markRow(r, it); } if (scroll) { const i = idx(id), box = $('list'), H = rowH(); if (i * H < box.scrollTop || (i + 1) * H > box.scrollTop + box.clientHeight - 60) box.scrollTop = Math.max(0, i * H - 40); drawList(true); } drawRail(); ring(); }
  const rowOf = (e) => { const r = e.target.closest('.row'); return r && S.items[idx(r.dataset.id)]; };
  $('rows').addEventListener('focusin', (e) => { const it = rowOf(e); if (it) select(it.id); });
  $('rows').addEventListener('input', (e) => { const it = rowOf(e), f = e.target.dataset.f; if (!it || !f) return; it[f] = f === 'qty' ? (e.target.value.trim() === '' ? 0 : C.parseQty(e.target.value)) : C.tidy(e.target.value).slice(0, C.LIMIT[f]); if (f === 'code') it.kind = ''; changed(it); });
  $('rows').addEventListener('change', (e) => { const it = rowOf(e), f = e.target.dataset.f; if (!it || !f) return; if (f === 'price' || f === 'old') { const n = C.parsePrice(it[f]); if (n != null) it[f] = C.money(n); } if (f === 'code') it.code = C.cleanCode(it.code); e.target.value = it[f]; changed(it); });
  $('rows').addEventListener('click', (e) => { const it = rowOf(e), b = e.target.closest('button'); if (!it) return; if (!b) { select(it.id); return; }
    if (b.dataset.step) { it.qty = C.clamp(it.qty + +b.dataset.step, 0, C.MAX_QTY); rowEls.get(it.id).querySelector('[data-f=qty]').value = it.qty; select(it.id); changed(it, true); }
    if (b.dataset.flag) select(it.id);
    if (b.dataset.del) remove(it.id); });
  $('rows').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.dataset.f) return; e.preventDefault(); const it = rowOf(e), i = idx(it.id), f = e.target.dataset.f, to = i + (e.shiftKey ? -1 : 1); if (to < 0) return;
    if (to >= S.items.length) { if (C.isBlank(it)) return; addRow(f); return; } $('list').scrollTop = Math.max($('list').scrollTop, (to + 2) * rowH() - ($('list').clientHeight || 1e9)); drawList(); focusCell(S.items[to].id, f);
  });
  // Dán nhiều dòng từ Excel: một cột thì điền dọc xuống, nhiều cột thì mở bảng chọn cột.
  $('rows').addEventListener('paste', (e) => {
    const f = e.target.dataset.f, t = e.clipboardData && e.clipboardData.getData('text'); if (!f || !t || !/[\n\t]/.test(t.trim())) return; e.preventDefault();
    const rows = X.parseCsv(t.includes('\t') ? t : t.split(/\r?\n/).map((x) => `"${x.replace(/"/g, '""')}"`).join('\n')); if (rows.some((r) => r.length > 1)) { openMap(rows, 'phần vừa dán'); return; }
    const was = snap(), i0 = idx(rowOf(e).id); rows.forEach((r, k) => { let it = S.items[i0 + k]; if (!it && S.items.length < C.MAX_ITEMS) { it = C.item({}); S.items.push(it); } if (it) { const n = f === 'price' || f === 'old' ? C.parsePrice(r[0]) : null; it[f] = f === 'qty' ? C.parseQty(r[0]) : n != null ? C.money(n) : C.tidy(r[0]).slice(0, C.LIMIT[f]); } });
    e.target.blur(); list(); changed(); toast(`Đã dán ${rows.length} dòng vào cột này.`, 'Hoàn tác', () => back(was));
  });
  function focusCell(id, f) { const r = rowEls.get(id); if (r) { const i = r.querySelector(`[data-f=${f}]`); i.focus(); if (i.select) i.select(); } }
  function addRow(f) { if (S.items.length >= C.MAX_ITEMS) return toast(`Danh sách đã đủ ${C.MAX_ITEMS} dòng. Xóa bớt hoặc chia thành hai lần in.`); const last = S.items[S.items.length - 1]; let it = last && C.isBlank(last) ? last : null; if (!it) { it = C.item({}); S.items.push(it); } sel = it.id; $('list').scrollTop = S.items.length * rowH(); drawList(true); const r = rowEls.get(it.id); if (r) M.run(r, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260 }); changed(); focusCell(it.id, typeof f === 'string' ? f : 'name'); }
  function remove(id) { const was = snap(), i = idx(id), it = S.items[i], r = rowEls.get(id), go = () => { S.items.splice(idx(id), 1); if (!S.items.length) S.items.push(C.item({})); if (sel === id) sel = null; list(); changed(null, true); }; if (i < 0 || (r && r.dataset.gone)) return; if (r) r.dataset.gone = '1';
    if (r && !M.reduced) M.run(r, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(-24px)' }], { duration: 150, fill: 'forwards' }).finished.then(go, go); else go(); toast(`Đã xóa ${it.name || 'một dòng'}.`, 'Hoàn tác', () => back(was)); }
  $('add').onclick = $('add2').onclick = () => addRow('name'); $('list').addEventListener('scroll', () => drawList(), { passive: true });
  function list() { rowEls.forEach((r) => r.remove()); rowEls.clear(); extra = 0; drawList(true); }

  // Rà cả danh sách từng chút một để hàng nghìn dòng không làm đứng trang.
  let scanJob = 0, issuesAt = [];
  function scan() {
    const job = ++scanJob, bad = [], miss = S.type === 'none' ? 0 : S.items.filter((x) => x.name && !x.code).length; let i = 0;
    $('gen').hidden = !miss; if (miss) $('gen-text').textContent = `Tạo mã cho ${miss} dòng trống`;
    const step = () => { if (job !== scanJob) return; const t0 = performance.now(); while (i < S.items.length && (i < 40 || performance.now() - t0 < 10)) { const it = S.items[i]; if (!C.isBlank(it) && serious(ink(it)).length) bad.push(it.id); i++; }
      if (i < S.items.length) { setTimeout(step, 0); return; } issuesAt = bad; const n = S.items.filter((x) => !C.isBlank(x)).length; $('issues').textContent = !n ? 'Chưa có mặt hàng nào.' : bad.length ? `${n} mặt hàng, ${bad.length} dòng cần xem lại` : `${n} mặt hàng, dòng nào cũng in ổn`; $('issues').classList.toggle('bad', bad.length > 0); $('next-issue').hidden = !bad.length; }; step();
  }
  $('next-issue').onclick = () => { if (!issuesAt.length) return; const at = issuesAt.indexOf(sel), id = issuesAt[(at + 1) % issuesAt.length]; if (sel === id) sel = null; select(id, true); };
  $('gen').onclick = () => { const was = snap(), e = S.items.filter((x) => x.name && !x.code), codes = C.internalCodes(S.items.map((x) => x.code), e.length, S.prefix); e.forEach((it, i) => { it.code = codes[i]; }); drawList(true); changed(); toast(`Đã tạo ${e.length} mã nội bộ, đầu số ${S.prefix}. Chỉ dùng trong cửa hàng của bạn.`, 'Hoàn tác', () => back(was)); };

  // ---------- Tờ tem trên thảm cắt ----------
  const PITCH = () => S.paper.ph + (isRoll() && S.paper.lh >= S.paper.ph - 0.5 ? 3 : 0), rollRows = () => Math.max(1, plan.pages.length);
  let vis = 5, geo = { bw: 0, bh: 0 };
  function measure() {
    const st = $('stage'), W = window.innerWidth, big = !phone(), side = big ? (openPanel ? 344 : 172) : 0, deskW = big ? Math.max(560, Math.min(640, W * 0.415)) : 0;
    const w = st.clientWidth || W - deskW - side, H = st.clientHeight || window.innerHeight - (big ? 72 + 58 : 64 + 62 + 100 + 60), p = S.paper, ml = big ? 30 : 24, mr = big ? 22 : 14, mt = isRoll() ? 0 : big ? 28 : 24, mb = big ? 18 : 12;
    if (isRoll()) { scale = Math.min((w - ml - mr) / p.pw, big ? 7 : 5, (H - 20) / (PITCH() * 2.3)); scale = Math.max(scale, 1.2) * zoom; vis = Math.max(1, Math.floor(H / (PITCH() * scale))); } else { const fw = (w - ml - mr) / p.pw, fh = (H - mt - mb) / p.ph; scale = Math.max(0.6, big ? Math.min(fw, fh) : Math.min(fw, Math.max(fh, fw * 0.8))) * zoom; }
    geo = { w, H, ml, mr, mt, mb, bw: p.pw * scale, bh: isRoll() ? Math.max(H, 60) : p.ph * scale };
  }
  const spot = (page, slot) => { const q = C.slot(S.paper, slot), dy = isRoll() ? (page - pg) * PITCH() : 0; return { x: q.x * scale, y: (q.y + dy) * scale, w: q.w * scale, h: q.h * scale }; };
  const setBox = (e, q) => { e.style.left = q.x.toFixed(2) + 'px'; e.style.top = q.y.toFixed(2) + 'px'; e.style.width = q.w.toFixed(2) + 'px'; e.style.height = q.h.toFixed(2) + 'px'; };
  const inkEls = new Map();
  /** Vẽ lại phần đang thấy. move: tem trượt từ chỗ cũ sang chỗ mới. */
  function draw(move) {
    plan = C.plan(S.items, S.paper, S.used); const nPages = plan.pages.length; pg = C.clamp(pg, 0, nPages - 1); measure(); const per = plan.per, used = new Set(S.used), roll = isRoll(), sh = $('sheet');
    $('board').style.width = geo.bw + geo.ml + geo.mr + 'px'; $('board').style.height = (roll ? geo.H : geo.bh + geo.mt + geo.mb) + 'px'; for (const id of ['feed']) { $(id).style.left = geo.ml + 'px'; $(id).style.top = geo.mt + 'px'; $(id).style.width = geo.bw + 'px'; $(id).style.height = geo.bh + 'px'; }
    $('mat').style.setProperty('--cm', scale * 10 + 'px'); $('mat').style.setProperty('--gx', Math.max(0, (geo.w - geo.bw - geo.ml - geo.mr) / 2) + geo.ml + 'px'); $('mat').style.setProperty('--gy', geo.mt + 'px'); $('mat').classList.toggle('roll', roll); $('mat').classList.toggle('mm', scale * 1 >= 2.3); $('stage').classList.toggle('zoomed', zoom > 1); sh.style.setProperty('--r', S.paper.r * scale + 'px'); sh.classList.toggle('mono', S.mono);
    $('under').hidden = roll || pg >= nPages - 1;
    const pages = []; if (roll) for (let i = Math.max(0, pg - vis); i <= Math.min(nPages - 1, pg + vis * 2); i++) pages.push(i); else pages.push(pg);
    // tem trắng và ô đã bóc
    const stock = $('stock'), hits = $('hits'), frag = document.createDocumentFragment(), hf = document.createDocumentFragment(), at = new Map();
    for (const g of pages) { if (roll) { const b = h('div', { class: 'web' }); setBox(b, { x: 0, y: (g - pg) * PITCH() * scale, w: geo.bw, h: PITCH() * scale + 0.6 }); frag.append(b); } for (const c of plan.pages[g] || []) at.set(g * per + c.slot, c); }
    for (const g of pages) for (let i = 0; i < per; i++) {
      const gone = g === 0 && used.has(i), q = spot(g, i), c = at.get(g * per + i), it = c && S.items[c.i], e = h('div', { class: gone ? 'hole' : 'tem', 'data-s': g * per + i }); setBox(e, q); frag.append(e);
      if (!roll || (g >= pg && g < pg + vis + 1)) { const can = g === 0 && per > 1, b = h('button', { type: 'button', class: 'hit' + (gone ? ' off' : ''), 'data-s': g * per + i, tabindex: '-1', 'aria-pressed': can ? String(gone) : null, 'data-id': it ? it.id : null, 'aria-label': `Ô ${i + 1}: ${gone ? 'đã bóc' : it ? it.name || it.code : 'còn trống'}${can ? gone ? '. Bấm để đặt tem lại' : '. Bấm nếu tem này đã bóc' : ''}` }); setBox(b, q); hf.append(b); }
    }
    stock.replaceChildren(frag); const foc = document.activeElement && document.activeElement.classList.contains('hit') ? document.activeElement.dataset.s : null; hits.replaceChildren(hf); const first = foc != null ? hits.querySelector(`[data-s="${foc}"]`) : hits.firstElementChild; if (first) { first.tabIndex = 0; if (foc != null) first.focus({ preventScroll: true }); }
    // phần in
    const box = $('inks'), now = new Map(), fresh = []; for (const g of pages) for (const c of plan.pages[g] || []) { const it = S.items[c.i], key = it.id + ':' + c.k, q = spot(g, c.slot); now.set(key, { x: q.x, y: q.y, g }); let e = inkEls.get(key); const r = ink(it); if (!e) { e = h('div', { class: 'ink' }); inkEls.set(key, e); fresh.push([e, c.slot]); } if (e._svg !== r || e._w !== S.paper.lw || e._h !== S.paper.lh) { e.innerHTML = svgOf(it); e._svg = r; e._w = S.paper.lw; e._h = S.paper.lh; } e.dataset.id = it.id; setBox(e, q); if (!e.isConnected) box.append(e); }
    for (const [key, e] of inkEls) if (!now.has(key)) { inkEls.delete(key); if (move && !M.reduced) M.run(e, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(26px,0)' }], { duration: 200, fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove()); else e.remove(); }
    if (move && !M.reduced) { let n = 0; for (const [key, q] of now) { const o = lastPos.get(key); if (o && (o.g === q.g || roll) && Math.abs(o.x - q.x) + Math.abs(o.y - q.y) > 1) M.run(inkEls.get(key), [{ transform: `translate(${o.x - q.x}px,${o.y - q.y}px)` }, { transform: 'none' }], { duration: 460, easing: M.ease.soft, delay: (move.delay || 0) + Math.min(n++, 24) * 9, fill: 'backwards' }); } if (!move.quiet) fresh.forEach(([e], i) => M.run(e, [{ opacity: 0, transform: 'scale(.93)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: (move.delay || 0) + Math.min(i, 30) * 12 })); }
    lastPos = now; ruler(); ring(); words();
  }
  function ring() { document.querySelectorAll('#hits .hit').forEach((b) => b.classList.toggle('sel', !!sel && b.dataset.id === sel)); }
  function ruler() {
    const p = S.paper, big = !phone(), hh = isRoll() ? Math.floor((geo.H / scale - 4) / 10) * 10 : p.ph, W = geo.bw + geo.ml, H = geo.bh + geo.mt; let d = '', t = ''; const x0 = geo.ml, y0 = geo.mt, one = scale >= 2.1;
    if (!isRoll()) for (let i = 0; i <= p.pw; i++) { const k = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : one ? 3 : 0; if (k) d += `M${(x0 + i * scale).toFixed(1)} ${y0 - 3}v-${k}`; if (i % 10 === 0 && (scale >= 1.45 || i % 20 === 0)) t += `<text x="${(x0 + i * scale).toFixed(1)}" y="${y0 - 13}" text-anchor="middle">${i / 10}</text>`; }
    for (let i = 0; i <= hh; i++) { const k = i % 10 === 0 ? 7 : i % 5 === 0 ? 5 : one ? 3 : 0; if (k) d += `M${x0 - 3} ${(y0 + i * scale).toFixed(1)}h-${k}`; if (i % 10 === 0 && i && (scale >= 1.45 || i % 20 === 0)) t += `<text x="${x0 - 13}" y="${(y0 + i * scale + 4).toFixed(1)}" text-anchor="end">${i / 10}</text>`; }
    $('ruler').innerHTML = `<svg width="${W + 20}" height="${H + 4}" viewBox="0 0 ${W + 20} ${H + 4}"><path d="${d}" stroke="#cfe6df" stroke-width="1" fill="none"/><g fill="#e6f3ef" font-size="${big ? 11 : 10}" style="font-family:'Be Vietnam Pro';font-weight:500">${t}</g></svg>`;
  }
  function counts() { const n = plan.total, s = plan.sheets, roll = isRoll(); return { n, s, text: !n ? 'Chưa có tem' : roll && S.paper.cols === 1 ? `${C.money(n)} tem` : `${C.money(n)} tem, ${C.money(s)} ${roll ? 'hàng' : 'tờ'}` }; }
  function words() {
    const c = counts(), roll = isRoll(), p = S.paper, N = plan.pages.length; for (const id of ['sum', 'dock-sum']) if ($(id).textContent !== c.text) { $(id).textContent = c.text; M.run($(id), [{ transform: 'translateY(5px)', opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 220 }); }
    if (!busy) { $('print-btn').textContent = c.n ? `In ${C.money(c.n)} tem` : 'In tem'; $('dock-print').textContent = 'In'; } $('print-btn').disabled = $('dock-print').disabled = !c.n || busy;
    $('tab-desk').textContent = `Hàng (${S.items.filter((x) => !C.isBlank(x)).length})`;
    $('k-paper').textContent = p.id === 'custom' ? `Tự đặt, ${C.mm(p.lw)} × ${C.mm(p.lh)}` : p.name; $('k-ink').textContent = { auto: 'Tự chọn', ean13: 'EAN', code128: 'Code 128', qr: 'QR', none: 'Không in mã' }[S.type] + (S.mono ? ', chỉ đen' : ', đủ màu'); $('k-cal').textContent = C.isCal(S.cal[p.kind]) ? 'Đã căn' : 'Chưa căn';
    const wide = p.id === 'custom' && p.kind === 'sheet' && p.pw > p.ph; $('howto').textContent = plan.capped ? `Mỗi lần in tối đa ${C.money(C.MAX_LABELS)} tem. Phần còn lại hãy in ở lần sau.` : `Trong hộp thoại in, chọn tỷ lệ 100%, lề Không có, khổ ${roll || p.id === 'custom' ? `${C.mm(p.pw)} × ${C.mm(p.ph)} mm` : p.ph === 210 ? 'A5' : 'A4'}${wide ? ' nằm ngang' : ''}. Muốn file PDF thì chọn Lưu dưới dạng PDF.`;
    const per = plan.per, canUse = per > 1 && pg === 0; $('usedbox').hidden = !canUse; $('used-clear').hidden = !S.used.length; if (document.activeElement !== $('used-n')) { const u = [...S.used].sort((a, b) => a - b), pre = u.every((x, i) => x === i); $('used-n').value = pre ? u.length : ''; $('used-n').placeholder = pre ? '0' : '…'; }
    $('pager').hidden = N < 2; if (roll) { const b = Math.min(N, pg + vis); $('pageno').textContent = `Hàng ${pg + 1} đến ${b} / ${C.money(N)}`; $('prev').disabled = pg <= 0; $('next').disabled = pg + vis >= N; } else { $('pageno').textContent = `Tờ ${pg + 1} / ${C.money(N)}`; $('prev').disabled = pg <= 0; $('next').disabled = pg >= N - 1; }
    $('prev').setAttribute('aria-label', roll ? 'Lùi cuộn tem' : 'Tờ trước'); $('next').setAttribute('aria-label', roll ? 'Cuốn tiếp' : 'Tờ sau'); $('zoom-out').disabled = zoom <= 1; $('zoom-in').disabled = zoom >= 2.6; $('samplebar').hidden = !S.sample;
  }
  function turn(d) { const N = plan.pages.length; if (isRoll()) { const k = Math.max(1, vis - 1), to = C.clamp(pg + d * k, 0, Math.max(0, N - vis)), by = to - pg; if (!by) return; pg = to; lastPos = new Map(); draw(); M.run($('sheet'), [{ transform: `translateY(${by * PITCH() * scale}px)` }, { transform: 'none' }], { duration: 760, easing: M.ease.spring }); return; }
    const to = C.clamp(pg + d, 0, N - 1); if (to === pg) return; pg = to; inkEls.forEach((e) => e.remove()); inkEls.clear(); draw(); M.run($('sheet'), d > 0 ? [{ transform: 'translate(8px,7px)', opacity: 0.6 }, { transform: 'none', opacity: 1 }] : [{ transform: 'translate(-46%,-3%) rotate(-3deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420 });
    if (d > 0) { const g = $('sheet').cloneNode(false); g.removeAttribute('id'); g.classList.add('leaving'); $('feed').append(g); const end = () => g.remove(); M.run(g, [{ transform: 'none', opacity: 1 }, { transform: 'translate(-40%,-3%) rotate(-3deg)', opacity: 0 }], { duration: 320, fill: 'forwards' }).finished.then(end, end); } }
  $('prev').onclick = () => turn(-1); $('next').onclick = () => turn(1);
  const setZoom = (z) => { zoom = C.clamp(Math.round(z * 100) / 100, 1, 2.6); draw(); }; $('zoom-in').onclick = () => setZoom(zoom * 1.4); $('zoom-out').onclick = () => setZoom(zoom / 1.4 < 1.1 ? 1 : zoom / 1.4);

  // ---------- Bóc tem đã dùng ----------
  /** Đánh dấu các ô của tờ đầu là đã bóc (on) hoặc đặt tem lại. */
  function peel(slots, on) {
    const u = new Set(S.used), per = plan.per, todo = slots.filter((s) => s >= 0 && s < per && u.has(s) !== on); if (!todo.length) return;
    const gone = on ? todo.slice(0, 14).map((s) => { const c = (plan.pages[0] || []).find((x) => x.slot === s); return [spot(0, s), c ? svgOf(S.items[c.i]) : '']; }) : []; todo.forEach((s) => (on ? u.add(s) : u.delete(s)));
    S.used = [...u].sort((a, b) => a - b); pg = 0; draw({ delay: on ? 170 : 0, quiet: true }); gone.forEach(([q, html], i) => window.TemPeel.lift(M, $('sheet'), q, html, S.paper.r * scale, i * 55));
    if (!on) todo.slice(0, 14).forEach((s, i) => M.run($('stock').querySelector(`[data-s="${s}"]`), [{ transform: 'translate(16px,-30px) rotate(5deg) scale(1.07)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: i * 30 })); save();
  }
  let drag = null; const hitAt = (e) => { const x = document.elementFromPoint && document.elementFromPoint(e.clientX, e.clientY); return x && x.closest ? x.closest('.hit') : null; };
  $('hits').addEventListener('pointerdown', (e) => { const b = e.target.closest('.hit'); if (!b || e.pointerType === 'touch' || e.button || +b.dataset.s >= plan.per || plan.per < 2) return; drag = { on: !S.used.includes(+b.dataset.s), start: +b.dataset.s, seen: new Set() }; });
  window.addEventListener('pointermove', (e) => { if (!drag) return; const b = hitAt(e); if (!b) return; const s = +b.dataset.s; if (s === drag.start && !drag.seen.size) return; const add = [drag.start, s].filter((x) => x < plan.per && !drag.seen.has(x)); add.forEach((x) => drag.seen.add(x)); if (add.length) peel(add, drag.on); });
  window.addEventListener('pointerup', () => { if (drag && drag.seen.size) { const d = drag; setTimeout(() => { if (drag === d) drag = null; }, 0); d.done = true; } else drag = null; });
  $('hits').addEventListener('click', (e) => { const b = e.target.closest('.hit'); if (!b) return; if (drag && drag.done) { drag = null; return; } const s = +b.dataset.s; if (s < plan.per && plan.per > 1) peel([s], !S.used.includes(s)); else if (b.dataset.id) select(b.dataset.id, true); });
  $('hits').addEventListener('keydown', (e) => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -S.paper.cols, ArrowDown: S.paper.cols }[e.key], b = e.target.closest('.hit'); if (!k || !b) return; const to = $('hits').querySelector(`[data-s="${+b.dataset.s + k}"]`); if (to) { e.preventDefault(); b.tabIndex = -1; to.tabIndex = 0; to.focus(); } });
  $('used-n').addEventListener('change', (e) => { const v = e.target.value.trim(), n = v === '' ? 0 : Math.floor(Number(v)); if (!Number.isFinite(n) || n < 0) { words(); e.target.value = ''; return; } const m = Math.min(n, plan.per), u = new Set(S.used), off = [...u].filter((x) => x >= m), on = Array.from({ length: m }, (_, i) => i).filter((x) => !u.has(x)); e.target.blur(); if (off.length) peel(off, false); if (on.length) peel(on, true); words(); });
  $('used-n').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }); $('used-clear').onclick = () => { peel(S.used.slice(), false); };

  // ---------- Mẫu tem ----------
  const PRINTS = { ke: ['old', 'note', 'unit', 'price'], giam: ['old', 'note', 'unit', 'price'], treo: ['old', 'unit', 'price', 'shop'], hsd: ['note', 'price', 'unit'], toi: ['price'], kho: ['unit', 'note'] };
  function drawRail() {
    const it = S.items[idx(sel)] && !C.isBlank(S.items[idx(sel)]) ? S.items[idx(sel)] : S.items.find((x) => !C.isBlank(x)) || C.item({ name: 'Tên hàng', price: '25.000', code: '2000000000015', unit: 'cái' }), a = S.paper.lw / S.paper.lh, W = phone() ? 104 : 132, H = phone() ? 62 : 82, w = Math.min(W, H * a), hh = w / a, box = $('designs');
    if (!box.children.length) for (const [id, name] of C.TEMPLATES) box.append(h('button', { type: 'button', class: 'design', role: 'radio', 'data-t': id }, h('span', { class: 'mini' }), h('span', { class: 'dname' }, name)));
    for (const b of box.children) { const on = b.dataset.t === S.tpl, m = b.firstChild, r = ink(it, b.dataset.t); b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (m._r !== r || m._w !== w) { m.innerHTML = svgOf(it, b.dataset.t); m._r = r; m._w = w; m.style.width = w.toFixed(1) + 'px'; m.style.height = hh.toFixed(1) + 'px'; m.style.borderRadius = (S.paper.r * w) / S.paper.lw + 'px'; } }
    const has = { old: S.items.some((x) => x.old), note: S.items.some((x) => x.note), unit: S.items.some((x) => x.unit), price: S.items.some((x) => x.price) }, miss = [['price', 'giá'], ['old', 'giá gốc'], ['unit', 'đơn vị'], ['note', 'HSD, ghi chú']].filter(([f]) => has[f] && !PRINTS[S.tpl].includes(f)).map((x) => x[1]); $('dropped').textContent = miss.length ? `Mẫu này không in: ${miss.join(', ')}.` : '';
  }
  function setTpl(t) { if (t === S.tpl) return; S.tpl = t; draw(); drawRail(); changed(null, false, true); if (!M.reduced) [...inkEls.values()].slice(0, 80).forEach((e, i) => M.run(e, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 260, delay: Math.min(i, 40) * 11 })); }
  $('designs').addEventListener('click', (e) => { const b = e.target.closest('.design'); if (b) setTpl(b.dataset.t); });
  $('designs').addEventListener('keydown', (e) => { const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!k) return; e.preventDefault(); const T = C.TEMPLATES, i = T.findIndex((t) => t[0] === S.tpl), n = T[(i + k + T.length) % T.length][0]; setTpl(n); $('designs').querySelector(`[data-t=${n}]`).focus(); });

  // ---------- Bảng cài đặt ----------
  const mini = (p) => { const k = 46 / Math.max(p.pw, p.ph), W = p.pw * k, H = p.ph * k; let d = ''; for (let i = 0; i < C.perSheet(p); i++) { const q = C.slot(p, i), g = 0.45; d += `M${(q.x * k + g).toFixed(1)} ${(q.y * k + g).toFixed(1)}h${(q.w * k - 2 * g).toFixed(1)}v${(q.h * k - 2 * g).toFixed(1)}h-${(q.w * k - 2 * g).toFixed(1)}z`; } return `<svg viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}" width="${W.toFixed(1)}" height="${H.toFixed(1)}" aria-hidden="true"><path fill="#cfdcd8" d="M0 0h${W.toFixed(1)}v${H.toFixed(1)}H0z"/><path fill="#fff" d="${d}"/></svg>`; };
  const field = (id, label, value, onchange, opt) => { const o = opt || {}, i = h('input', { id, value: String(value), inputmode: 'decimal', autocomplete: 'off', maxlength: o.max || 8 }); i.addEventListener('change', () => onchange(i.value.trim(), i)); return h('div', { class: 'field' }, h('label', { for: id }, label), h('div', { class: 'num' }, i, o.suffix === '' ? null : h('span', {}, o.suffix || 'mm'))); };
  const numOf = (s) => (s === '' ? NaN : Number(String(s).replace('−', '-').replace(',', '.')));
  const PANELS = {
    paper(box) {
      box.append(h('h2', {}, 'Khổ giấy')); for (const [kind, title] of [['sheet', 'Tờ tem A4, A5'], ['roll', 'Cuộn cho máy in nhiệt']]) box.append(h('h3', {}, title), h('div', { class: 'papers' }, C.PAPERS.filter((p) => p.kind === kind).map((p) => { const b = h('button', { type: 'button', class: 'paper', 'aria-pressed': String(S.paper.id === p.id), 'data-paper': p.id, onclick: () => setPaper(p.id) }); b.innerHTML = mini(p); b.append(h('span', {}, h('b', {}, p.name.replace(/^Cuộn |^A4, /g, '')), h('small', {}, kind === 'roll' && !/×/.test(p.name) ? `tem ${C.mm(p.lw)} × ${C.mm(p.lh)}` : kind === 'sheet' ? `${C.mm(p.lw)} × ${C.mm(p.lh)}` : `giấy rộng ${C.mm(p.pw)}`))); return b; })));
      const p = S.paper, F = (f) => field('p-' + f, C.NAMES[f], C.mm(p[f]), (v) => editPaper(f, v), { suffix: f === 'cols' || f === 'rows' ? '' : 'mm' });
      box.append(h('h3', {}, 'Kích thước thật'), h('p', { class: 'note' }, 'Mỗi hãng cắt tem một kiểu. Đo tờ tem của bạn bằng thước rồi sửa ở đây.'), p.kind === 'sheet' && Math.min(p.ml, p.mt, p.pw - p.ml - p.cols * p.lw - (p.cols - 1) * p.gx, p.ph - p.mt - p.rows * p.lh - (p.rows - 1) * p.gy) < 4 ? h('p', { class: 'calnow' }, 'Khổ này có tem nằm sát mép giấy. Phần lớn máy in gia đình bỏ trắng 3 đến 5 mm quanh mép, nên chữ sát mép có thể bị mất.') : null, h('p', { class: 'err', id: 'paper-err', role: 'alert', hidden: true }), h('div', { class: 'fields' }, ['lw', 'lh', 'cols', 'rows', 'ml', 'mt', 'gx', 'gy', 'pw', 'ph', 'r'].map(F)));
      if (p.kind === 'roll') box.append(choice('Độ nét của máy in nhiệt', 'dpi', [[203, '203 dpi', 'Phần lớn máy in tem nhỏ'], [300, '300 dpi', 'Vạch mảnh hơn, chứa được mã dài hơn']], S.dpi, (v) => { S.dpi = v; changed(); }));
    },
    ink(box) {
      box.append(h('h2', {}, 'Mã và mực'), choice('Loại mã', 'type', [['auto', 'Tự chọn', 'Đủ 13 hoặc 8 số đúng chuẩn thì in EAN, còn lại in Code 128. Mẫu kệ kho in QR'], ['ean13', 'Chỉ EAN', 'Báo lỗi nếu mã không phải EAN'], ['code128', 'Code 128', 'Chữ không dấu và số, dài tùy ý'], ['qr', 'QR', 'Quét bằng điện thoại, chứa được chữ có dấu'], ['none', 'Không in mã', 'Chỉ in tên và giá']], S.type, (v) => { S.type = v; drawList(true); changed(); }),
        toggle('mono', 'Chỉ dùng mực đen', 'Cho máy in nhiệt hoặc máy in đen trắng', S.mono, (v) => { S.mono = v; changed(); }), toggle('cut', 'In đường cắt quanh tem', 'Khi in lên giấy thường rồi cắt tay', S.cut, (v) => { S.cut = v; draw(); save(); }),
        h('div', { class: 'field wide' }, h('label', { for: 'shop' }, 'Tên cửa hàng, in trên mẫu Treo quần áo'), h('input', { id: 'shop', value: S.shop, maxlength: 60, autocomplete: 'off', oninput: (e) => { S.shop = C.tidy(e.target.value); changed(); } })),
        h('div', { class: 'field wide' }, h('label', { for: 'prefix' }, 'Hai số đầu của mã nội bộ'), h('select', { id: 'prefix', onchange: (e) => { S.prefix = e.target.value; save(); } }, Array.from({ length: 10 }, (_, i) => h('option', { value: String(20 + i), selected: S.prefix === String(20 + i) }, String(20 + i)))), h('p', { class: 'note' }, 'Đầu 20 đến 29 dành cho dùng trong cửa hàng. Hàng bán ra ngoài cần mã đăng ký chính thức. Nếu cân điện tử của bạn in mã đầu 20, chọn số khác.')));
    },
    cal(box) {
      const c = S.cal[S.paper.kind], t = C.testSpec(S.paper), v = { rx: t.rx, ry: t.ry, cx: t.cx, cy: t.cy }, got = {}, err = h('p', { class: 'err', id: 'cal-err', role: 'alert', hidden: true });
      box.append(h('h2', {}, 'Căn máy in'), h('p', { class: 'note' }, 'Máy in nào cũng kéo giấy lệch một chút. In một trang thử lên giấy thường, đo bằng thước, gõ số đo vào đây. Từ đó về sau tem in trúng ô.'), h('p', { class: 'calnow' }, h('b', {}, C.isCal(c) ? 'Đang chỉnh: ' : 'Chưa chỉnh gì cho ' + (isRoll() ? 'máy in cuộn.' : 'máy in tờ.')), C.isCal(c) ? `dời ngang ${C.mm(c.ox)} mm, dời dọc ${C.mm(c.oy)} mm, co giãn ${C.mm(c.sx * 100)}% và ${C.mm(c.sy * 100)}%.` : ''), h('button', { type: 'button', class: 'btn solid', id: 'test-print', onclick: printTest }, 'In trang thử có thước'), h('h3', {}, 'Số đo trên giấy'));
      const put = (k, label) => { const f = field('cal-' + k, label, '', () => {}, {}); got[k] = f.querySelector('input'); got[k].placeholder = C.mm(v[k]); return f; };
      box.append(h('div', { class: 'fields one' }, put('rx', `Thước ngang, từ 0 đến ${t.rx}`), put('ry', `Thước dọc, từ 0 đến ${t.ry}`), put('cx', 'Dấu cộng cách mép trái'), put('cy', 'Dấu cộng cách mép trên')), err,
        h('div', { class: 'fixes' }, h('button', { type: 'button', class: 'btn solid', id: 'cal-apply', onclick: () => { const g = {}; for (const k in got) g[k] = got[k].value.trim() === '' ? v[k] : numOf(got[k].value); const r = C.calibrate(t, c || C.NOCAL, g); for (const k in got) got[k].setAttribute('aria-invalid', String(r.errs.some((e) => e.field === k))); if (r.errs.length) { err.textContent = r.errs[0].msg; err.hidden = false; return; } const was = snap(); S.cal[S.paper.kind] = r.cal; save(); words(); showPanel('cal', true); toast('Đã lưu mức căn. In thêm một trang thử để kiểm lại.', 'Hoàn tác', () => back(was)); } }, 'Lưu số đo'), C.isCal(c) ? h('button', { type: 'button', class: 'btn', id: 'cal-reset', onclick: () => { const was = snap(); S.cal[S.paper.kind] = null; save(); words(); showPanel('cal', true); toast('Đã bỏ mức căn cũ.', 'Hoàn tác', () => back(was)); } }, 'Bỏ căn chỉnh') : null), h('p', { class: 'note' }, 'Ô để trống được hiểu là in đúng.'));
    },
  };
  function choice(title, name, opts, val, fn) { return h('fieldset', { class: 'choice' }, h('legend', {}, title), opts.map(([v, t, d]) => h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === val, onchange: () => fn(v) }), h('span', {}, h('b', {}, t), d ? h('small', {}, d) : null)))); }
  function toggle(id, t, d, val, fn) { return h('label', { class: 'toggle' }, h('input', { type: 'checkbox', id: 't-' + id, role: 'switch', checked: val, onchange: (e) => fn(e.target.checked) }), h('i', { 'aria-hidden': 'true' }), h('span', {}, h('b', {}, t), h('small', {}, d))); }
  function showPanel(name, keep) {
    const p = $('panel'), was = openPanel, top = keep ? p.scrollTop : 0; openPanel = name; document.querySelectorAll('.key').forEach((k) => k.setAttribute('aria-expanded', String(k.dataset.panel === name))); $('mat').classList.toggle('open', !!name);
    if (!name) { const hide = () => { if (!openPanel) p.hidden = true; }; if (was && !M.reduced) M.run(p, [{ transform: 'none' }, { transform: phone() ? 'translateY(100%)' : 'translateX(100%)' }], { duration: 200, easing: 'ease-in', fill: 'forwards' }).finished.then((a) => { hide(); if (a && a.cancel) a.cancel(); }, hide); else hide(); draw(); return; }
    p.hidden = false; p.replaceChildren(h('button', { type: 'button', class: 'x', id: 'panel-x', 'aria-label': 'Đóng cài đặt', icon: 'x', onclick: () => { const k = document.querySelector(`.key[data-panel=${openPanel}]`); showPanel(null); if (k) k.focus(); } })); PANELS[name](p); p.scrollTop = top; if (!was) M.run(p, [{ transform: phone() ? 'translateY(100%)' : 'translateX(100%)' }, { transform: 'none' }], { duration: 380 }); if (!keep && was !== name) draw();
  }
  document.querySelectorAll('.key').forEach((k) => { k.onclick = () => showPanel(openPanel === k.dataset.panel ? null : k.dataset.panel); });
  function setPaper(id) { const was = S.paper.kind; S.paper = C.preset(id); S.used = []; pg = 0; zoom = 1; if (S.paper.kind !== was) S.mono = S.paper.kind === 'roll'; fresh(); if (openPanel) showPanel(openPanel, true); }
  function fresh() { inkEls.forEach((e) => e.remove()); inkEls.clear(); lastPos = new Map(); drawList(true); draw(); drawRail(); scan(); save(); M.run($('sheet'), [{ transform: isRoll() ? 'translateY(-34px)' : 'translateY(26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: M.ease.soft }); }
  function editPaper(f, v) {
    const n = numOf(v), next = Object.assign({}, S.paper, { [f]: Number.isFinite(n) ? C.r2(n) : NaN, id: 'custom', name: 'Tự đặt' }); if (next.kind === 'roll' && f === 'rows') next.kind = 'roll'; const errs = C.checkPaper(next), box = $('paper-err');
    document.querySelectorAll('#panel .fields input').forEach((i) => i.setAttribute('aria-invalid', String(errs.some((e) => 'p-' + e.field === i.id)))); if (errs.length) { box.textContent = errs[0].msg + (errs[0].msg.endsWith('.') ? '' : '.') + ' Khổ giấy chưa đổi.'; box.hidden = false; return; }
    box.hidden = true; const per = C.perSheet(next); S.paper = next; S.used = S.used.filter((x) => x < per); document.querySelectorAll('.paper').forEach((b) => b.setAttribute('aria-pressed', 'false')); $('p-' + f).value = C.mm(next[f]); drawList(true); changed(null, true);
  }

  // ---------- In ----------
  function buildPrint(kind) {
    const p = S.paper, cal = S.cal[p.kind], box = $('print'); $('page-css').textContent = L.pageCss(p); let html = '';
    if (kind === 'test') html = `<section class="psheet">${L.testSvg(p, cal)}</section>`; else { plan = C.plan(S.items, p, S.used); for (const page of plan.pages) if (page.length) html += `<section class="psheet">${L.sheetSvg(p, page, (i) => ink(S.items[i]).svg, cal, S.cut)}</section>`; } box.innerHTML = html;
  }
  /** Tờ giấy chạy lên khe máy in từng hàng một. */
  function feedOut() {
    if (M.reduced) return Promise.resolve(); const p = S.paper, roll = isRoll(), rows = roll ? Math.min(vis, 5) : p.rows, dist = roll ? rows * PITCH() * scale : geo.bh + geo.mt + 6, f = [], ms = Math.min(1150, 260 + rows * 85);
    for (let i = 0; i < rows; i++) { const y = roll ? (dist * i) / rows : i ? geo.mt + (C.slot(p, i * p.cols).y) * scale : 0; f.push({ transform: `translateY(${-y}px)`, offset: i / rows, easing: 'cubic-bezier(.5,0,.2,1)' }); } f.push({ transform: `translateY(${-dist}px)`, offset: 1 }); return M.run($('feed'), f, { duration: ms, easing: 'linear', fill: 'forwards' }).finished.catch(() => {});
  }
  async function print(kind) {
    if (busy) return; if (kind !== 'test' && !plan.total) { select(S.items[0].id, true); return; } busy = true; words(); $('mat').classList.add('printing'); $('print-btn').textContent = 'Đang nạp giấy'; if (phone()) go('mat');
    try { buildPrint(kind); printing = kind; if (document.fonts && document.fonts.ready) await document.fonts.ready; if (kind !== 'test') { $('stage').scrollTop = 0; if (!isRoll() && pg) { pg = 0; draw(); } await feedOut(); } window.print(); } finally {
      busy = false; $('mat').classList.remove('printing'); words(); if ($('feed').getAnimations) $('feed').getAnimations().forEach((a) => a.cancel()); if (kind !== 'test') { M.run($('feed'), [{ transform: isRoll() ? 'translateY(-20px)' : 'translateY(60px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: M.ease.soft }); after(); } }
  }
  function after() { if (isRoll() && S.paper.cols === 1) return; const left = plan.left, taken = plan.taken.slice(), full = !left; if (full && !S.used.length) return; toast(full ? 'In xong thì tờ cuối vừa hết tem.' : `In xong, ${isRoll() ? 'hàng' : 'tờ'} cuối còn ${left} tem trống.`, full ? 'Sang tờ mới' : 'Nhớ chỗ trống cho lần sau', () => { const was = snap(); S.used = full ? [] : taken; pg = 0; draw({ quiet: true }); save(); toast('Lần in sau sẽ bắt đầu từ ô trống đầu tiên.', 'Hoàn tác', () => back(was)); }, 60000); }
  function printTest() { print('test'); }
  $('print-btn').onclick = $('dock-print').onclick = () => print('labels');
  window.addEventListener('beforeprint', () => { if (!printing) buildPrint('labels'); }); window.addEventListener('afterprint', () => { printing = null; });

  // ---------- Nhập, xuất ----------
  function importErr(t) { $('import-err').textContent = t || ''; $('import-err').hidden = !t; }
  async function readFile(file) { importErr(); if (!file) return; if (file.size > 20e6) return importErr('File lớn hơn 20 MB. Hãy tách bớt sheet hoặc lưu thành .csv rồi thử lại.');
    try { const rows = await X.readTable(file, file.name); if (!rows.some((r) => r.some((c) => String(c || '').trim()))) throw new Error('empty'); if (/\ufffd/.test(rows.slice(0, 30).flat().join(''))) return importErr('File này không đọc được chữ. Mở bằng Excel, lưu lại dạng .xlsx rồi nhập lại.'); openMap(rows, file.name); } catch (e) { importErr(e.message === 'empty' ? 'File này không có dòng nào ở sheet đầu tiên. Kiểm tra lại rồi nhập lại.' : /\.xls\b|hỏng|bảng tính|sheet/.test(e.message) ? (/đời cũ/.test(e.message) ? 'File .xls đời cũ chưa đọc được. Mở bằng Excel, lưu lại dạng .xlsx rồi nhập lại.' : 'File bị hỏng hoặc không phải bảng tính. Mở bằng Excel, lưu lại dạng .xlsx rồi nhập lại.') : 'Không đọc được file này. Chọn file .xlsx hoặc .csv.'); } }
  $('import').onclick = () => $('file').click(); $('file').onchange = (e) => { const f = e.target.files[0]; readFile(f); try { e.target.value = ''; } catch (x) { /* bỏ qua */ } };
  let depth = 0; const hasFile = (e) => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  window.addEventListener('dragenter', (e) => { if (hasFile(e)) { depth++; $('drop').hidden = false; } }); window.addEventListener('dragleave', (e) => { if (hasFile(e) && --depth <= 0) { depth = 0; $('drop').hidden = true; } }); window.addEventListener('dragover', (e) => { if (hasFile(e)) e.preventDefault(); }); window.addEventListener('drop', (e) => { if (!hasFile(e)) return; e.preventDefault(); depth = 0; $('drop').hidden = true; readFile(e.dataTransfer.files[0]); });
  const MAPF = [['', 'Bỏ qua'], ['name', 'Tên hàng'], ['price', 'Giá bán'], ['old', 'Giá gốc'], ['code', 'Mã'], ['unit', 'Đơn vị'], ['qty', 'Số tem'], ['hsd', 'Hạn sử dụng'], ['note', 'Ghi chú']];
  function openMap(rows, from) {
    const g = C.autoMap(rows), wide = Math.min(40, Math.max(...rows.slice(0, 200).map((r) => r.length))), map = g.map, dlg = $('mapdlg'), err = h('p', { class: 'err', role: 'alert', hidden: true }), sum = h('p', { class: 'mapsum' }); let header = g.header;
    const sels = Array.from({ length: wide }, (_, j) => h('select', { 'aria-label': `Cột ${j + 1} là gì`, onchange: (e) => { for (const f in map) if (map[f] === j) delete map[f]; if (e.target.value) { map[e.target.value] = j; } sync(); } }, MAPF.map(([v, t]) => h('option', { value: v }, t))));
    const head = h('input', { type: 'checkbox', id: 'has-head', checked: header >= 0, onchange: (e) => { header = e.target.checked ? Math.max(0, g.header) : -1; sync(); } }), body = h('tbody', {});
    const sync = () => { sels.forEach((s, j) => { const f = Object.keys(map).find((k) => map[k] === j) || ''; s.value = f; s.classList.toggle('on', !!f); }); body.replaceChildren(...rows.slice(Math.max(0, header), Math.max(0, header) + 6).map((r, i) => h('tr', { class: i === 0 && header >= 0 ? 'hd' : null }, Array.from({ length: wide }, (_, j) => h('td', { class: Object.values(map).includes(j) ? 'on' : null }, String(r[j] == null ? '' : r[j]).slice(0, 60)))))); const r = C.rowsToItems(rows, header, map); sum.textContent = `Sẽ nhập ${C.money(r.items.length)} mặt hàng.${r.skipped ? ` Bỏ qua ${C.money(r.skipped)} dòng không có tên và mã.` : ''}${r.over ? ` Mỗi danh sách tối đa ${C.money(C.MAX_ITEMS)} dòng, ${C.money(r.over)} dòng cuối bị bỏ lại.` : ''}`; };
    const use = (replace) => { if (map.name == null && map.code == null) { err.textContent = 'Chọn ít nhất một cột là Tên hàng hoặc Mã.'; err.hidden = false; return; } const r = C.rowsToItems(rows, header, map); if (!r.items.length) { err.textContent = 'Không có dòng nào nhập được. Kiểm tra lại cột Tên hàng.'; err.hidden = false; return; }
      const was = snap(), keep = replace || S.sample ? [] : S.items.filter((x) => !C.isBlank(x)); S.items = keep.concat(r.items).slice(0, C.MAX_ITEMS); if (S.sample) { S.sample = false; S.shop = S.shop === 'Tạp hóa Mẫu' ? '' : S.shop; } sel = null; pg = 0; dlg.close(); $('list').scrollTop = replace ? 0 : keep.length * rowH(); list(); changed(null, true); [...rowEls.values()].slice(0, 14).forEach((e, i) => M.run(e, [{ opacity: 0, transform: 'translateX(-18px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: i * 28 })); toast(`Đã nhập ${C.money(r.items.length)} mặt hàng.`, 'Hoàn tác', () => back(was)); };
    dlg.replaceChildren(h('button', { type: 'button', class: 'x', 'aria-label': 'Đóng', icon: 'x', onclick: () => dlg.close() }), h('h2', { id: 'map-title' }, 'Cột nào là gì?'), h('p', { class: 'note' }, `Đã đoán sẵn từ ${from}. Chỗ nào sai thì chọn lại.`), h('label', { class: 'check' }, head, 'Dòng đầu là tiêu đề'), h('div', { class: 'maptable', tabindex: '0', role: 'region', 'aria-label': 'Xem trước dữ liệu' }, h('table', {}, h('thead', {}, h('tr', {}, sels.map((s) => h('th', {}, s)))), body)), err, h('div', { class: 'mapfoot' }, sum, h('div', { class: 'fixes' }, S.sample || S.items.every(C.isBlank) ? null : h('button', { type: 'button', class: 'btn', id: 'map-add', onclick: () => use(false) }, 'Thêm vào cuối danh sách'), h('button', { type: 'button', class: 'btn solid', id: 'map-use', onclick: () => use(true) }, S.sample || S.items.every(C.isBlank) ? 'Nhập danh sách' : 'Thay danh sách đang có'))));
    sync(); dlg.showModal(); M.run(dlg, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 320 });
  }
  const menu = (on) => { $('data-menu').hidden = !on; $('data-btn').setAttribute('aria-expanded', String(on)); if (on) M.run($('data-menu'), [{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 170 }); };
  $('data-btn').onclick = (e) => { e.stopPropagation(); menu($('data-menu').hidden); }; document.addEventListener('click', (e) => { if (!e.target.closest('.menuwrap')) menu(false); }); $('data-menu').addEventListener('click', () => menu(false));
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!$('data-menu').hidden) { menu(false); $('data-btn').focus(); } else if (openPanel && !$('mapdlg').open) showPanel(null); });
  const day = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  $('backup').onclick = () => { download(JSON.stringify(S, null, 1), `tem-nhan-${day()}.json`, 'application/json'); toast('Đã tải file sao lưu. Giữ file này để khôi phục khi đổi máy.'); };
  $('restore').onclick = () => $('file-backup').click(); $('file-backup').onchange = async (e) => { const f = e.target.files[0]; importErr(); if (!f) return; try { let o; try { o = JSON.parse(await (f.text ? f.text() : new Response(f).text())); } catch (x) { throw new Error('File này không phải file sao lưu, hoặc đã bị hỏng. Chọn file có tên bắt đầu bằng tem-nhan.'); } const next = C.restore(o), was = snap(); S = next; sel = null; pg = 0; all(); toast(`Đã khôi phục ${S.items.length} dòng.`, 'Hoàn tác', () => back(was)); } catch (x) { importErr(x.message); } try { e.target.value = ''; } catch (x) { /* bỏ qua */ } };
  const XT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', HEAD = ['Tên hàng', 'Giá bán', 'Giá gốc', 'Mã vạch', 'Đơn vị', 'Số lượng tem', 'Ghi chú'], cell = (s) => { const n = C.parsePrice(s); return n == null ? s : n; };
  $('export').onclick = () => download(X.writeXlsx([HEAD].concat(S.items.filter((x) => !C.isBlank(x)).map((x) => [x.name, cell(x.price), cell(x.old), x.code, x.unit, x.qty, x.note])), 'Tem nhãn'), `tem-nhan-${day()}.xlsx`, XT);
  $('template').onclick = () => download(X.writeXlsx([HEAD, ['Ví dụ: Nước mắm cá cơm', 68000, '', '2000000000015', 'chai 500 ml', 4, 'HSD 20/12/2027']], 'Tem nhãn'), 'mau-danh-sach-tem.xlsx', XT);
  function wipe(msg) { const was = snap(), cal = S.cal, paper = S.paper; S = C.blank(); S.cal = cal; S.paper = paper; S.mono = paper.kind === 'roll'; sel = S.items[0].id; pg = 0; importErr(); all(true); toast(msg, 'Hoàn tác', () => back(was)); if (phone()) go('desk'); focusCell(S.items[0].id, 'name'); }
  $('start-real').onclick = () => wipe('Đã xóa dữ liệu mẫu. Gõ tên hàng hoặc nhập từ Excel.'); $('clear').onclick = () => wipe('Đã xóa danh sách.');

  // ---------- Hai khung trên điện thoại ----------
  const app = $('app'); function go(p) { const x = p === 'mat' ? $('mat').offsetLeft : 0; if (app.scrollTo && phone()) app.scrollTo({ left: x, behavior: M.reduced ? 'auto' : 'smooth' }); tab(p === 'mat' ? 1 : 0); }
  function tab(k) { $('segi').style.transform = `translateX(${k * 100}%)`; $('tab-desk').setAttribute('aria-selected', String(k < 0.5)); $('tab-mat').setAttribute('aria-selected', String(k >= 0.5)); }
  $('tab-desk').onclick = () => go('desk'); $('tab-mat').onclick = () => go('mat'); app.addEventListener('scroll', () => { if (phone() && app.scrollWidth > app.clientWidth) tab(C.clamp(app.scrollLeft / (app.scrollWidth - app.clientWidth), 0, 1)); }, { passive: true });

  // ---------- Nối lại ----------
  let raf = 0; /** Dữ liệu vừa đổi. it: chỉ một dòng đổi; move: cho tem trượt sang chỗ mới. */
  function changed(it, move) { save(); const rows = it ? [it] : null; if (raf) cancelAnimationFrame(raf); const go = () => { raf = 0; draw(move ? {} : null); drawRail(); if (rows) rows.forEach((x) => { const r = rowEls.get(x.id); if (r) markRow(r, x); }); else rowEls.forEach((r, id) => { const x = S.items[idx(id)]; if (x) markRow(r, x); }); scan(); }; if (it && !move && S.items.length > 60) raf = requestAnimationFrame(go); else go(); }
  function all(quiet) { inkEls.forEach((e) => e.remove()); inkEls.clear(); lastPos = new Map(); zoom = 1; list(); draw(quiet ? null : {}); drawRail(); scan(); if (openPanel) showPanel(openPanel, true); save(); }
  let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { list(); draw(); drawRail(); if (!phone()) app.scrollLeft = 0; }, 80); }); window.addEventListener('pagehide', saveNow);
  window.TemNhanApp = { get state() { return S; }, get plan() { return plan; }, peel, buildPrint, readFile, openMap, setPaper, select, print, turn, get page() { return pg; } };

  // ---------- Mở trang ----------
  const intro = S.sample && S.used.length && !M.reduced ? S.used.slice() : null; if (intro) S.used = [];
  list(); draw(); drawRail(); scan(); if (phone() && S.sample) { app.scrollLeft = $('mat').offsetLeft; tab(1); }
  if (!M.reduced) { M.run($('feed'), [{ transform: 'translateY(46px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480 }); M.stagger($('designs').children, [{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { each: 35, delay: 120, duration: 360 }); }
  if (intro) setTimeout(() => { if (!S.used.length && S.sample) peel(intro, true); }, 380);
})();
