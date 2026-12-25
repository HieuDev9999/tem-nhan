/* core.js: phần tính toán của Tem Nhãn, không đụng tới DOM. MIT.
   Đọc giá, đoán cột Excel, kiểm mã, khổ giấy, xếp tem vào tờ, căn máy in. Mọi kích thước là mm. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./barcode.js'), require('./lib/vietqr.js')); else root.TemNhanCore = make(root.TemBarcode, root.VietQR); })(typeof self !== 'undefined' ? self : this, function (BC, QR) {
  'use strict';
  const MIN_MODULE = 0.25, MAX_ITEMS = 5000, MAX_LABELS = 5000, MAX_QTY = 9999;
  const r2 = (n) => Math.round(n * 100) / 100, clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const mm = (n, d) => { const s = (Math.round(n * 10 ** (d == null ? 2 : d)) / 10 ** (d == null ? 2 : d)).toString(); return s.replace('-', '−').replace('.', ','); };
  const group = (n) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const plain = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
  const tidy = (s) => String(s == null ? '' : s).normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\ufeff]+/g, ' ').replace(/ {2,}/g, ' ').trim();

  // ---------- Giá ----------
  /** "18.500đ", "18,5k", "1tr2", 18500 -> số nguyên đồng. Không hiểu thì trả null. */
  function parsePrice(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 && raw < 1e12 ? Math.round(raw) : null;
    let s = String(raw == null ? '' : raw).toLowerCase().normalize('NFC').replace(/[\s\u00a0]/g, '').replace(/(vnđ|vnd|đồng|dong|đ|₫)$/, ''); if (!s) return null;
    let m = /^(\d+)(?:tr|triệu|trieu|m)(\d{1,3})?$/.exec(s); if (m) return Math.round(+m[1] * 1e6 + (m[2] ? +m[2] * 10 ** (6 - m[2].length) : 0));
    let k = 1; m = /^([\d.,]+)(k|n|nghìn|nghin|ngàn|ngan|tr|triệu|trieu|m)$/.exec(s); if (m) { s = m[1]; k = /^(tr|m)/.test(m[2]) ? 1e6 : 1e3; }
    if (!/^\d[\d.,]*$/.test(s)) return null;
    let n;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s) && k === 1 && new Set(s.replace(/\d/g, '')).size === 1) n = +s.replace(/[.,]/g, '');
    else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) n = +s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(s)) n = +s.replace(/,/g, '');
    else if (/^\d+([.,]\d+)?$/.test(s)) n = +s.replace(',', '.'); else return null;
    if (k === 1 && n < 1000 && !Number.isInteger(n)) return null; // "18.5" không rõ là 18 đồng rưỡi hay 18.500
    n = Math.round(n * k); return n < 1e12 ? n : null;
  }
  const money = (n) => group(n);
  /** Phần trăm giảm, làm tròn xuống để không nói quá. */
  const discount = (price, old) => (price != null && old != null && old > price && old > 0 ? Math.floor(((old - price) / old) * 100) : 0);

  // ---------- Mặt hàng ----------
  let seq = 0; const uid = () => 'h' + Date.now().toString(36) + (++seq).toString(36);
  const FIELDS = ['name', 'price', 'old', 'code', 'unit', 'note'], LIMIT = { name: 200, price: 30, old: 30, code: 300, unit: 40, note: 300 };
  function item(o) {
    const it = { id: o && typeof o.id === 'string' && /^[\w-]{1,40}$/.test(o.id) ? o.id : uid() };
    for (const f of FIELDS) it[f] = tidy(o && o[f]).slice(0, LIMIT[f]);
    it.qty = parseQty(o && o.qty); it.kind = o && ['qr', 'code128'].includes(o.kind) ? o.kind : ''; return it;
  }
  function parseQty(v) { if (v === '' || v == null) return 1; const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/\.(?=\d{3}$)/, '').replace(',', '.')); return Number.isFinite(n) ? clamp(Math.floor(n), 0, MAX_QTY) : 1; }
  const isBlank = (it) => !it.name && !it.code && !it.price;

  // ---------- Đoán cột ----------
  const RULES = {
    name: [[/^ten (hang|san pham|sp|hang hoa|mat hang|mon)( .*)?$/, 10], [/^(mat hang|san pham|hang hoa|ten)$/, 9], [/^(product|product name|name|item)$/, 8], [/^(mo ta|dien giai)/, 4]],
    price: [[/^(gia )?(khuyen mai|km|sale|uu dai)( .*)?$|^gia (sau giam|giam|moi)/, 11], [/^gia (ban|le|ban le)\b/, 10], [/^(gia|don gia|price|thanh tien 1)( vnd| d)?$/, 9], [/^gia (si|buon)/, 2]],
    old: [[/^gia (goc|cu|niem yet|truoc giam|thi truong|chua giam)/, 10], [/^(niem yet|old price|gia nyt|gia ny)/, 9]],
    code: [[/^(ma vach|barcode|ma barcode|bar code|ean|upc|gtin)/, 10], [/^(ma hang|ma sp|ma san pham|ma hang hoa|sku|ma noi bo)/, 8], [/^(ma|code|ma so)$/, 7]],
    unit: [[/^(don vi|don vi tinh|dvt|dv)( .*)?$/, 10], [/^(quy cach|size|kich co|unit)/, 8]],
    qty: [[/^(so luong tem|so tem|sl tem|tem can in|so ban in|so tem .*)$/, 12], [/^(so luong|sl|qty|quantity|s luong)$/, 8], [/^(so luong|sl) (in|nhap)/, 7]],
    hsd: [[/^(hsd|han su dung|han dung|han sd|expiry|exp|ngay het han)/, 10]],
    note: [[/^(ghi chu|note|notes|chu thich)/, 10], [/^(xuat xu|thanh phan)/, 5]],
  };
  const score = (f, h) => { for (const [re, s] of RULES[f]) if (re.test(h)) return s; return 0; };
  /** Tìm dòng tiêu đề và đoán mỗi cột là gì. Trả {header, map:{name:0,...}}. Không có tiêu đề thì đoán theo nội dung. */
  function autoMap(rows) {
    let head = -1, bestN = 0;
    for (let i = 0; i < Math.min(12, rows.length); i++) { const n = new Set(); rows[i].forEach((c) => { const h = plain(c); if (h && h.length < 40) for (const f in RULES) if (score(f, h) >= 5) { n.add(f); break; } }); if (n.size > bestN && (n.size > 1 || rows[i].filter((c) => c !== '').length === 1)) { bestN = n.size; head = i; } }
    const map = {}, used = new Set();
    if (head >= 0) {
      const cand = []; rows[head].forEach((c, j) => { const h = plain(c); if (h) for (const f in RULES) { const s = score(f, h); if (s) cand.push([s, -j, f, j]); } });
      cand.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
      for (const [, , f, j] of cand) if (!(f in map) && !used.has(j)) { map[f] = j; used.add(j); }
      // Có cả "giá khuyến mãi" và "giá bán": giá bán trở thành giá gốc.
      if (!('old' in map) && 'price' in map && score('price', plain(rows[head][map.price])) === 11) { const j = rows[head].findIndex((c, k) => !used.has(k) && score('price', plain(c)) >= 9); if (j >= 0) { map.old = j; used.add(j); } }
      return { header: head, map };
    }
    const wide = Math.max(0, ...rows.slice(0, 50).map((r) => r.length)), sample = rows.slice(0, 50), st = [];
    for (let j = 0; j < wide; j++) { const v = sample.map((r) => String(r[j] == null ? '' : r[j]).trim()).filter(Boolean), n = v.length || 1; st.push({ j, n: v.length, text: v.filter((x) => /[^\d\s.,₫đ]{2,}/i.test(x) && !/^\d+[./-]\d/.test(x)).length / n, ean: v.filter((x) => /^(\d{8}|\d{12,13})$/.test(x)).length / n, money: v.filter((x) => { const p = parsePrice(x); return p != null && p >= 500 && String(p).length < 9; }).length / n, small: v.filter((x) => /^\d{1,3}$/.test(x)).length / n, date: v.filter((x) => /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(x)).length / n, len: v.reduce((a, x) => a + x.length, 0) / n }); }
    const take = (f, key, min, by) => { const c = st.filter((x) => !used.has(x.j) && x.n && x[key] >= min).sort((a, b) => (by ? b[by] - a[by] : 0) || b[key] - a[key] || a.j - b.j)[0]; if (c) { map[f] = c.j; used.add(c.j); } };
    take('hsd', 'date', 0.6); take('code', 'ean', 0.5); take('name', 'text', 0.5, 'len'); take('price', 'money', 0.6); take('old', 'money', 0.6); take('qty', 'small', 0.6);
    if (map.old != null) { const pairs = sample.map((r) => [parsePrice(r[map.price]), parsePrice(r[map.old])]).filter((p) => p[0] && p[1]); if (pairs.filter((p) => p[1] < p[0]).length > pairs.length / 2) [map.price, map.old] = [map.old, map.price]; }
    return { header: -1, map };
  }
  /** Đổi bảng thô thành danh sách hàng theo bản đồ cột. */
  function rowsToItems(rows, header, map) {
    const items = []; let skipped = 0, over = 0; const at = (r, f) => (map[f] == null || map[f] < 0 ? '' : tidy(r[map[f]]));
    for (let i = header + 1; i < rows.length; i++) {
      const r = rows[i]; if (!r.some((c) => String(c == null ? '' : c).trim())) continue;
      const name = at(r, 'name'), code = at(r, 'code').replace(/^'/, '');
      if ((!name && !code) || (/^(tong|tong cong|cong)$/.test(plain(name)) && !code)) { skipped++; continue; }
      if (items.length >= MAX_ITEMS) { over++; continue; }
      const h = at(r, 'hsd'), hsd = h && !/^(hsd|exp|hạn)/i.test(h) ? 'HSD ' + h : h, price = at(r, 'price'), old = at(r, 'old'), pn = parsePrice(price), on = parsePrice(old);
      items.push(item({ name, code, unit: at(r, 'unit'), price: price === '' && on != null ? money(on) : pn != null ? money(pn) : price, old: price === '' ? '' : on != null ? money(on) : old, qty: at(r, 'qty'), note: [hsd, at(r, 'note')].filter(Boolean).join('; ') }));
    }
    return { items, skipped, over };
  }

  // ---------- Mã ----------
  const cleanCode = (raw) => { const s = tidy(raw).replace(/^'/, ''), d = s.replace(/[\s-]/g, ''); return /^\d{8}$|^\d{12,13}$/.test(d) ? d : /^\d{7,14}\.0+$/.test(s) ? s.replace(/\.0+$/, '') : s; };
  /** Mã nội bộ EAN-13 cho n mặt hàng, đầu số 20 đến 29, không đụng mã đang có. */
  function internalCodes(existing, n, prefix) {
    const p = /^2\d$/.test(prefix) ? prefix : '20', have = new Set(existing.map(cleanCode)); let k = 0;
    for (const c of have) if (c.length === 13 && c.startsWith(p) && BC.validEan(c)) { const v = +c.slice(2, 12); if (v < 1e9) k = Math.max(k, v); }
    const out = []; while (out.length < n) { k++; const b = p + String(k).padStart(10, '0'), c = b + BC.checkDigit(b); if (!have.has(c)) out.push(c); } return out;
  }
  /** Chọn loại mã và dựng ký hiệu. type: auto | ean13 | code128 | qr | none. Trả {sym, issues, code}. */
  function resolveCode(it, type) {
    const t = it.kind || type || 'auto', c = cleanCode(it.code), issues = [], add = (level, id, msg, fixes) => issues.push({ level, id, msg, fixes: fixes || [] });
    const qr = { do: 'qr', label: 'In dạng QR' }, own = { do: 'internal', label: 'Tạo mã nội bộ' };
    const done = (sym) => ({ sym: sym || null, issues, code: c });
    if (type === 'none') return done(); if (!c) return done();
    if (/^\d[.,]\d+e\+\d+$/i.test(c)) { add('error', 'sci', 'Excel đã viết tắt mã này nên mất mấy số cuối. Đổi cột mã trong Excel sang dạng Văn bản rồi nhập lại, hoặc gõ lại mã.', [own]); return done(); }
    if (t === 'qr') { try { return done({ type: 'qr', text: c, m: QR.matrix(c, c.length > 80 ? 'L' : 'M') }); } catch (e) { add('error', 'long', 'Nội dung dài quá sức chứa của mã QR. Rút ngắn lại.'); return done(); } }
    if (/[^\x20-\x7e]/.test(c)) { add('error', 'accent', 'Mã vạch không chứa được chữ có dấu tiếng Việt. Dùng một mã nội bộ bằng số, hoặc in dạng QR.', [own, qr]); return done(); }
    if (t === 'code128') { if (c.length > 48) { add('error', 'long', `Mã dài ${c.length} ký tự, quá dài cho mã vạch. In dạng QR sẽ gọn hơn.`, [qr]); return done(); } return done(BC.code128(c)); }
    if (/^\d{13}$|^\d{8}$/.test(c) && BC.validEan(c)) return done(c.length === 13 ? BC.ean13(c) : BC.ean8(c));
    if (/^\d{12}$/.test(c) && BC.validEan('0' + c)) return done(BC.ean13('0' + c));
    const strict = t === 'ean13', tail = strict ? '' : ' Tạm in bằng Code 128.';
    if (/^\d{13}$/.test(c)) { const f = c.slice(0, 12) + BC.checkDigit(c.slice(0, 12)); add(strict ? 'error' : 'warn', 'check', `Số cuối phải là ${f[12]}, không phải ${c[12]}. Có thể gõ nhầm một số nào đó, hãy so với mã trên bao bì.${tail}`, [{ do: 'code', value: f, label: `Sửa thành ${f}` }]); return done(strict ? null : BC.code128(c)); }
    if (/^\d{12}$/.test(c)) { const f = c + BC.checkDigit(c); add(strict ? 'error' : 'warn', 'check', `Mã mới có 12 số, thiếu số kiểm tra ở cuối.${tail}`, [{ do: 'code', value: f, label: `Thêm số ${f[12]}` }]); return done(strict ? null : BC.code128(c)); }
    if (strict) { add('error', 'notean', 'EAN cần 8 hoặc 13 chữ số. Mã này không phải.', [own, { do: 'code128', label: 'In dạng Code 128' }]); return done(); }
    if (c.length > 48) { add('error', 'long', `Mã dài ${c.length} ký tự, quá dài cho mã vạch. In dạng QR sẽ gọn hơn.`, [qr]); return done(); }
    return done(BC.code128(c));
  }

  // ---------- Khổ giấy ----------
  const P = (id, name, kind, pw, ph, cols, rows, lw, lh, ml, mt, gx, gy, r, hint) => ({ id, name, kind, pw, ph, cols, rows, lw, lh, ml, mt, gx, gy, r, hint });
  const PAPERS = [
    P('a4-21', 'A4, 21 tem', 'sheet', 210, 297, 3, 7, 63.5, 38.1, 7.25, 15.15, 2.5, 0, 1.5), P('a4-40', 'A4, 40 tem', 'sheet', 210, 297, 4, 10, 48.5, 25.4, 8, 21.5, 0, 0, 0), P('a4-65', 'A4, 65 tem', 'sheet', 210, 297, 5, 13, 38.1, 21.2, 4.75, 10.7, 2.5, 0, 1.2), P('a4-24', 'A4, 24 tem', 'sheet', 210, 297, 3, 8, 70, 37, 0, 0.5, 0, 0, 0), P('a4-14', 'A4, 14 tem', 'sheet', 210, 297, 2, 7, 99.1, 38.1, 4.65, 15.15, 2.5, 0, 1.5), P('a4-8', 'A4, 8 tem', 'sheet', 210, 297, 2, 4, 99.1, 67.7, 4.65, 13.1, 2.5, 0, 2), P('a5-10', 'A5, 10 tem', 'sheet', 148, 210, 2, 5, 65, 36, 7, 10, 4, 2.5, 1.5),
    P('r-50', 'Cuộn 50 × 30', 'roll', 50, 30, 1, 1, 50, 30, 0, 0, 0, 0, 1.5), P('r-40', 'Cuộn 40 × 30', 'roll', 40, 30, 1, 1, 40, 30, 0, 0, 0, 0, 1.5), P('r-35-2', 'Cuộn 35 × 22, 2 cột', 'roll', 72, 22, 2, 1, 35, 22, 0, 0, 2, 0, 1), P('r-35-3', 'Cuộn 35 × 22, 3 cột', 'roll', 110, 22, 3, 1, 35, 22, 0.5, 0, 2, 0, 1), P('r-58', 'Cuộn 58 mm', 'roll', 58, 40, 1, 1, 48, 36, 5, 2, 0, 0, 0), P('r-80', 'Cuộn 80 mm', 'roll', 80, 50, 1, 1, 72, 46, 4, 2, 0, 0, 0),
  ];
  const BOUNDS = { pw: [20, 330], ph: [10, 490], cols: [1, 12], rows: [1, 40], lw: [12, 330], lh: [8, 490], ml: [0, 100], mt: [0, 100], gx: [0, 50], gy: [0, 50], r: [0, 10] };
  const NAMES = { pw: 'Rộng giấy', ph: 'Cao giấy', cols: 'Số cột', rows: 'Số hàng', lw: 'Rộng tem', lh: 'Cao tem', ml: 'Lề trái', mt: 'Lề trên', gx: 'Khe ngang', gy: 'Khe dọc', r: 'Bo góc' };
  /** Lỗi của khổ giấy: [{field, msg}]. Rỗng là dùng được. */
  function checkPaper(p) {
    const e = [];
    for (const f in BOUNDS) { const v = p[f], [a, b] = BOUNDS[f]; if (typeof v !== 'number' || !Number.isFinite(v)) e.push({ field: f, msg: `${NAMES[f]} cần là một số` }); else if (v < a || v > b) e.push({ field: f, msg: `${NAMES[f]} từ ${a} đến ${b}` }); else if ((f === 'cols' || f === 'rows') && !Number.isInteger(v)) e.push({ field: f, msg: `${NAMES[f]} cần là số nguyên` }); }
    if (e.length) return e;
    const w = p.ml + p.cols * p.lw + (p.cols - 1) * p.gx - p.pw, h = p.mt + p.rows * p.lh + (p.rows - 1) * p.gy - p.ph;
    if (w > 0.011) e.push({ field: 'lw', msg: `Tem tràn khỏi mép phải ${mm(w)} mm. Giảm bề rộng tem, lề trái hoặc khe ngang.` });
    if (h > 0.011) e.push({ field: 'lh', msg: `Tem tràn khỏi mép dưới ${mm(h)} mm. Giảm chiều cao tem, lề trên hoặc khe dọc.` });
    return e;
  }
  const perSheet = (p) => p.cols * p.rows;
  /** Vị trí ô thứ i (từ 0, trái sang phải, trên xuống dưới). */
  function slot(p, i) { const c = i % p.cols, r = Math.floor(i / p.cols); return { x: r2(p.ml + c * (p.lw + p.gx)), y: r2(p.mt + r * (p.lh + p.gy)), w: p.lw, h: p.lh, c, r }; }
  /** Xếp tem vào tờ, bỏ qua những ô đã bóc của tờ đầu. Trả {total, pages:[[{i,k,slot}]], sheets, left}. */
  function plan(items, p, used) {
    const per = perSheet(p), skip = new Set((used || []).filter((n) => Number.isInteger(n) && n >= 0 && n < per)), pages = []; let total = 0, capped = false, s = 0, page = [];
    const next = () => { while (s < per && !pages.length && skip.has(s)) s++; if (s >= per) { pages.push(page); page = []; s = 0; next(); } };
    out: for (let i = 0; i < items.length; i++) { if (isBlank(items[i])) continue; for (let k = 0; k < items[i].qty; k++) { if (total >= MAX_LABELS) { capped = true; break out; } next(); page.push({ i, k, slot: s++ }); total++; } }
    if (page.length || !pages.length) pages.push(page);
    const sheets = pages.filter((x) => x.length).length, last = pages[pages.length - 1], taken = new Set(last.map((x) => x.slot)); if (pages.length === 1) skip.forEach((x) => taken.add(x));
    return { total, pages, sheets, per, capped, left: total ? per - taken.size : 0, taken: [...taken].sort((a, b) => a - b) };
  }

  // ---------- Căn máy in ----------
  const NOCAL = { sx: 1, sy: 1, ox: 0, oy: 0 };
  /** Trang in thử của một khổ giấy: dấu cộng ở (cx, cy), thước dài rx ngang và ry dọc. */
  function testSpec(p) { const big = p.pw >= 100 && p.ph >= 100, c = big ? 20 : 5, len = (n) => Math.min(big ? 150 : 40, Math.floor((n - c - (big ? 10 : 3)) / 10) * 10); return { cx: c, cy: c, rx: Math.max(10, len(p.pw)), ry: Math.max(10, len(p.ph)) }; }
  /** Từ số đo trên trang in thử (in với cal hiện tại) suy ra mức chỉnh mới.
     Máy in biến điểm q thành k*q + d. Ta in q = s*p + o. Muốn k*q + d = p nên s = 1/k, o = -d/k. */
  function calibrate(spec, cal, got) {
    const c = cal || NOCAL, axis = (len, at, s0, o0, mLen, mAt) => { const k = mLen / (len * s0), d = mAt - k * (s0 * at + o0); return [1 / k, -d / k]; };
    const errs = [], ok = (f, v, want, tol, name) => { if (!Number.isFinite(v)) errs.push({ field: f, msg: `${name}: gõ số đo được, tính bằng mm` }); else if (Math.abs(v - want) > tol) errs.push({ field: f, msg: `${name} lệch quá xa (cần khoảng ${mm(want)} mm). Kiểm tra lại đã in ở tỷ lệ 100% chưa.` }); };
    ok('rx', got.rx, spec.rx, Math.max(2, spec.rx * 0.08), 'Thước ngang'); ok('ry', got.ry, spec.ry, Math.max(2, spec.ry * 0.08), 'Thước dọc'); ok('cx', got.cx, spec.cx, 12, 'Cách mép trái'); ok('cy', got.cy, spec.cy, 12, 'Cách mép trên');
    if (errs.length) return { errs };
    const [sx, ox] = axis(spec.rx, spec.cx, c.sx, c.ox, got.rx, got.cx), [sy, oy] = axis(spec.ry, spec.cy, c.sy, c.oy, got.ry, got.cy), q = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
    return { errs, cal: { sx: q(sx, 5), sy: q(sy, 5), ox: q(ox, 3), oy: q(oy, 3) } };
  }
  const isCal = (c) => !!c && (c.sx !== 1 || c.sy !== 1 || c.ox !== 0 || c.oy !== 0);

  // ---------- Trạng thái ----------
  const TEMPLATES = [['ke', 'Kệ siêu thị'], ['giam', 'Giảm giá'], ['treo', 'Treo quần áo'], ['hsd', 'Tem phụ, HSD'], ['toi', 'Mã tối giản'], ['kho', 'Kệ kho']];
  const preset = (id) => { const p = PAPERS.find((x) => x.id === id) || PAPERS[0], o = Object.assign({}, p); delete o.hint; return o; };
  const blank = () => ({ v: 1, sample: false, shop: '', items: [item({})], paper: preset('a4-21'), tpl: 'ke', type: 'auto', mono: false, cut: false, dpi: 203, prefix: '20', used: [], cal: { sheet: null, roll: null } });
  function sample() {
    const s = blank(); s.sample = true; s.shop = 'Tạp hóa Mẫu'; s.used = [0, 1, 2];
    const raw = [['Nước mắm cá cơm 40 độ đạm', '68.000', '', 'chai 500 ml', '', 4], ['Gạo thơm hạt dài', '125.000', '139.000', 'túi 5 kg', 'HSD 20/12/2027', 3], ['Mì trứng sợi nhỏ', '18.500', '', 'gói 400 g', '', 3], ['Bánh quy bơ hộp thiếc Trung thu, vị trà xanh và hạt điều rang muối', '159.000', '189.000', 'hộp', 'HSD 15/11/2027', 2], ['Cà phê rang xay', '92.000', '', 'gói 250 g', '', 3], ['Nước rửa chén hương chanh', '34.500', '42.000', 'chai 750 ml', '', 3], ['Ớt sấy dẻo', '27.000', '', 'hũ 100 g', 'HSD 01/09/2027', 2], ['Khăn lau đa năng', '9.000', '', 'cái', '', 2], ['Dầu đậu phộng ép lạnh', '215.000', '', 'chai 1 lít', '', 2]];
    const codes = internalCodes([], raw.length, '20'); codes[7] = 'KL-0042';
    s.items = raw.map((r, i) => item({ id: 'mau' + (i + 1), name: r[0], price: r[1], old: r[2], unit: r[3], note: r[4], qty: r[5], code: codes[i] })); return s;
  }
  /** Kiểm và dọn dữ liệu đọc lại từ file sao lưu hoặc localStorage. Sai dạng thì ném lỗi. */
  function restore(o) {
    if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.items)) throw new Error('Đây không phải file sao lưu của Tem Nhãn. Chọn file có tên bắt đầu bằng tem-nhan.');
    const s = blank(), num = (v, a, b, d) => (typeof v === 'number' && v >= a && v <= b ? v : d); s.sample = o.sample === true; s.shop = tidy(o.shop).slice(0, 60);
    const ids = new Set(); s.items = o.items.slice(0, MAX_ITEMS).filter((x) => x && typeof x === 'object').map((x) => { const it = item(x); if (ids.has(it.id)) it.id = uid(); ids.add(it.id); return it; }); if (!s.items.length) s.items = [item({})];
    if (o.paper && !checkPaper(o.paper).length) { const p = {}; for (const f in BOUNDS) p[f] = o.paper[f]; const known = PAPERS.find((x) => x.id === o.paper.id); s.paper = Object.assign(p, { id: known ? known.id : 'custom', name: known ? known.name : 'Tự đặt', kind: o.paper.kind === 'roll' ? 'roll' : 'sheet' }); }
    if (TEMPLATES.some((t) => t[0] === o.tpl)) s.tpl = o.tpl; if (['auto', 'ean13', 'code128', 'qr', 'none'].includes(o.type)) s.type = o.type; s.mono = o.mono === true; s.cut = o.cut === true; s.dpi = o.dpi === 300 ? 300 : 203; if (/^2\d$/.test(o.prefix)) s.prefix = o.prefix;
    s.used = Array.isArray(o.used) ? [...new Set(o.used)].filter((n) => Number.isInteger(n) && n >= 0 && n < perSheet(s.paper)) : [];
    for (const k of ['sheet', 'roll']) { const c = o.cal && o.cal[k]; if (c && typeof c === 'object') s.cal[k] = { sx: num(c.sx, 0.85, 1.15, 1), sy: num(c.sy, 0.85, 1.15, 1), ox: num(c.ox, -20, 20, 0), oy: num(c.oy, -20, 20, 0) }; }
    return s;
  }
  return { MIN_MODULE, MAX_ITEMS, MAX_LABELS, MAX_QTY, r2, clamp, mm, money, plain, tidy, parsePrice, parseQty, discount, item, isBlank, FIELDS, LIMIT, autoMap, rowsToItems, cleanCode, internalCodes, resolveCode, PAPERS, BOUNDS, NAMES, checkPaper, perSheet, slot, plan, NOCAL, testSpec, calibrate, isCal, TEMPLATES, preset, blank, sample, restore, uid };
});
