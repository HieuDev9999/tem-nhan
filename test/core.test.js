'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../core.js'), L = require('../labels.js'), B = require('../barcode.js'), P = require('../peel.js'), X = require('../lib/xlsx-lite.js'), jsQR = require('jsqr'), V = require('../lib/vietqr.js');
const near = (a, b, t = 0.0051, m) => assert.ok(Math.abs(a - b) <= t, `${m || ''} ${a} khác ${b}`);

/* ---------- Bộ giải mã viết riêng cho kiểm thử, không dùng bảng nào của barcode.js ----------
   Đọc các vạch từ chính chuỗi SVG đã vẽ, đo bề ngang bằng mm rồi suy ra môđun. */
function barsOf(svg) { const m = /<path data-code="(\w+)"[^>]* d="([^"]*)"/.exec(svg); if (!m) return null; const o = []; m[2].replace(/M([\d.-]+) ([\d.-]+)h([\d.]+)v([\d.]+)/g, (_, x, y, w, h) => o.push({ x: x / 100, y: y / 100, w: w / 100, h: h / 100 })); return { type: m[1], bars: o }; }
function runs(bars) { const s = bars.slice().sort((a, b) => a.x - b.x), o = []; s.forEach((b, i) => { if (i) o.push(b.x - (s[i - 1].x + s[i - 1].w)); o.push(b.w); }); return o; }
const T128 = '6cc 66c 666 498 48c 44c 4c8 4c4 464 648 644 624 59c 4dc 4ce 5cc 4ec 4e6 672 65c 64e 6e4 674 76e 74c 72c 726 764 734 732 6d8 6c6 636 518 458 446 588 468 462 688 628 622 5b8 58e 46e 5d8 5c6 476 776 68e 62e 6e8 6e2 6ee 758 746 716 768 762 71a 77a 642 78a 530 50c 4b0 486 42c 426 590 584 4d0 4c2 434 432 612 650 7ba 614 47a 53c 4bc 49e 5e4 4f4 4f2 7a4 794 792 6de 6f6 7b6 578 51e 45e 5e8 5e2 7a8 7a2 5de 5ee 75e 7ae 684 690 69c'.split(' ').map((h) => parseInt(h, 16));
function read128(r) {
  const total = r.reduce((a, b) => a + b, 0), n = (r.length - 7) / 6; assert.ok(Number.isInteger(n), 'số vạch của Code 128'); const X = total / (n * 11 + 13), val = [];
  for (let k = 0; k < n; k++) { let bits = '', on = true; for (const w of r.slice(k * 6, k * 6 + 6)) { bits += (on ? '1' : '0').repeat(Math.round(w / X)); on = !on; } const v = T128.indexOf(parseInt(bits, 2)); assert.ok(bits.length === 11 && v >= 0, 'ký hiệu lạ ' + bits); val.push(v); }
  assert.equal(r.slice(-7).map((w) => Math.round(w / X)).join(''), '2331112', 'vạch dừng');
  const chk = val.pop(); assert.equal(val.reduce((a, v, i) => a + v * (i || 1), 0) % 103, chk, 'số kiểm tra Code 128');
  let set = 'ABC'[val.shift() - 103], out = '', shift = false; for (const v of val) { if (set === 'C') { if (v < 100) out += String(v).padStart(2, '0'); else set = v === 100 ? 'B' : 'A'; continue; } const s = shift ? (set === 'A' ? 'B' : 'A') : set; shift = false; if (v < 96) out += s === 'A' ? String.fromCharCode(v < 64 ? v + 32 : v - 64) : String.fromCharCode(v + 32); else if (v === 98) shift = true; else if (v === 99) set = 'C'; else if (v === 100) set = 'B'; else if (v === 101) set = 'A'; }
  return { text: out, X };
}
// Bề ngang 4 vạch của mỗi chữ số bộ L (trắng, đen, trắng, đen) theo chuẩn GS1; bộ G là đảo ngược.
const EANW = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'], PAR = ['000000', '001011', '001101', '001110', '010011', '011001', '011100', '010101', '010110', '011010'];
function readEan(r) {
  const n8 = r.length === 43, X = r.reduce((a, b) => a + b, 0) / (n8 ? 67 : 95), w = r.map((v) => Math.round(v / X)), half = n8 ? 4 : 6; assert.equal(r.length, n8 ? 43 : 59); assert.deepEqual(w.slice(0, 3), [1, 1, 1]); assert.deepEqual(w.slice(-3), [1, 1, 1]); const mid = 3 + half * 4; assert.deepEqual(w.slice(mid, mid + 5), [1, 1, 1, 1, 1]);
  let s = '', par = ''; for (let i = 0; i < half * 2; i++) { const at = 3 + i * 4 + (i >= half ? 5 : 0), k = w.slice(at, at + 4).join(''); let d = EANW.indexOf(k), g = 0; if (d < 0 && i < half) { d = EANW.indexOf([...k].reverse().join('')); g = 1; } assert.ok(d >= 0, 'chữ số lạ ' + k); s += d; if (i < half) par += g; }
  return { text: n8 ? s : PAR.indexOf(par) + s, X };
}
function decode(svg) { const b = barsOf(svg); return b.type === 'code128' ? read128(runs(b.bars)) : readEan(runs(b.bars)); }
function scanQr(svg) { // tô các ô đã vẽ lên ảnh rồi đưa cho jsQR
  const b = barsOf(svg), x0 = Math.min(...b.bars.map((q) => q.x)), y0 = Math.min(...b.bars.map((q) => q.y)), x1 = Math.max(...b.bars.map((q) => q.x + q.w)), k = 400 / (x1 - x0), N = 480, px = new Uint8ClampedArray(N * N * 4).fill(255);
  for (const q of b.bars) for (let y = Math.round((q.y - y0) * k); y < Math.round((q.y + q.h - y0) * k); y++) for (let x = Math.round((q.x - x0) * k); x < Math.round((q.x + q.w - x0) * k); x++) { const i = ((y + 40) * N + x + 40) * 4; px[i] = px[i + 1] = px[i + 2] = 0; } const r = jsQR(px, N, N); return r && r.data;
}
const opt = (o) => Object.assign({ w: 63.5, h: 38.1, r: 1.5, tpl: 'ke', type: 'auto', mono: false, shop: 'Tiệm Mẫu', dpi: 0 }, o), it = (o) => C.item(Object.assign({ name: 'Nước mắm', price: '68.000' }, o));

test('số kiểm tra EAN khớp các mã mẫu đã công bố', () => {
  for (const c of ['4006381333931', '5901234123457', '9780306406157', '96385074', '73513537', '0012345678905']) { assert.equal(B.checkDigit(c.slice(0, -1)), c.slice(-1), c); assert.ok(B.validEan(c)); }
  assert.equal(B.validEan('4006381333932'), false); assert.equal(B.validEan('12345'), false); assert.throws(() => B.ean13('4006381333932'));
});
test('EAN-13 vẽ ra tem đọc ngược lại đúng, đủ 10 kiểu số đầu', () => {
  for (let d = 0; d < 10; d++) { const b = d + '90123412345', c = b + B.checkDigit(b), r = L.render(it({ code: c }), opt()), got = decode(r.svg); assert.equal(got.text, c); near(got.X, r.code.module, 0.0006); assert.equal(r.code.type, 'ean13'); }
});
test('EAN: vạch biên dài hơn vạch thường, đủ vùng trắng hai bên, chữ số in đúng thứ tự', () => {
  const r = L.render(it({ code: '4006381333931' }), opt({ tpl: 'toi' })), b = barsOf(r.svg).bars, X = r.code.module, long = Math.max(...b.map((q) => q.h)), deep = b.filter((q) => Math.abs(q.h - long) < 0.01); assert.equal(deep.length, 6); assert.ok(long - Math.min(...b.map((q) => q.h)) > X * 2);
  near(b[0].x - r.code.x, 11 * X, 0.011); near(r.code.x + r.code.w - Math.max(...b.map((q) => q.x + q.w)), 7 * X, 0.011); assert.ok(r.code.x >= 0 && r.code.x + r.code.w <= 63.5);
  assert.equal([...r.svg.matchAll(/<text x="([\d.]+)"[^>]*>(\d)<\/text>/g)].sort((a, b) => a[1] - b[1]).map((m) => m[2]).join(''), '4006381333931');
});
test('EAN-8 và UPC-A (12 số) đọc đúng', () => {
  assert.equal(decode(L.render(it({ code: '96385074' }), opt()).svg).text, '96385074'); const r = L.render(it({ code: '012345678905' }), opt()); assert.equal(r.code.type, 'ean13'); assert.equal(decode(r.svg).text, '0012345678905'); assert.equal(r.issues.length, 0);
});
test('Code 128 đọc ngược đúng với nhiều loại nội dung', () => {
  for (const c of ['KL-0042', 'A', '1234', '12345', 'AO-SOMI-M-0001', 'abcDEF 123456xyz99', '99', '0', 'x1y22z333w4444', '~!@#$%^&*()', '2012345678']) { const r = L.render(it({ code: c, kind: 'code128' }), opt({ w: 200, h: 40, tpl: 'toi' })); assert.equal(decode(r.svg).text, c); }
});
test('Code 128 luôn dùng ít ký hiệu nhất (so với thử hết mọi cách)', () => {
  const brute = (t) => { let best = Infinity; const go = (i, set, n) => { if (n >= best) return; if (i === t.length) { best = n; return; } const c = t.charCodeAt(i); if (/^\d\d/.test(t.slice(i))) go(i + 2, 'C', n + (set === 'C' ? 1 : 2)); for (const s of 'AB') { const ok = s === 'A' ? c < 96 : c >= 32; if (!ok) continue; go(i + 1, s, n + (set === s ? 1 : 2)); if (set !== s && set !== 'C') go(i + 1, set, n + 2); } }; for (const s of 'ABC') go(0, s, 1); return best + 2; };
  let seed = 7; const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n, abc = ['1', '2', '3', 'A', 'b', '\t', '-', '7']; for (let k = 0; k < 120; k++) { let s = ''; for (let i = 0, n = 1 + rnd(8); i < n; i++) s += abc[rnd(8)]; assert.equal(B.code128Symbols(s).length, brute(s), JSON.stringify(s)); assert.equal(read128(runs(B.bars(B.code128(s).bits).map(([x, w]) => ({ x, w })))).text, s); }
});
test('QR trên tem được jsQR đọc đúng, kể cả tiếng Việt có dấu', () => {
  for (const c of ['2000000000015', 'KL-0042', 'https://example.com/hang/42', 'Nước mắm cá cơm, lô 12']) { const r = L.render(it({ code: c, kind: 'qr' }), opt()); assert.equal(scanQr(r.svg), c); } const k = L.render(it({ code: 'KL-0042' }), opt({ tpl: 'kho' })); assert.equal(k.code.type, 'qr'); assert.equal(scanQr(k.svg), 'KL-0042');
});
test('cả 6 mẫu, mọi khổ giấy có sẵn: mã nằm trọn trong tem, đọc được, chữ không tràn, không đè vạch', () => {
  for (const p of C.PAPERS) for (const [tpl] of C.TEMPLATES) for (const s of C.sample().items) {
    const r = L.render(s, opt({ w: p.lw, h: p.lh, tpl, dpi: p.kind === 'roll' ? 203 : 0 })), at = `${p.id} ${tpl} ${s.name}`; if (r.code.type === 'qr') assert.equal(scanQr(r.svg), s.code, at); else assert.equal(decode(r.svg).text, s.code, at);
    for (const b of barsOf(r.svg).bars) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= p.lw + 0.01 && b.y + b.h <= p.lh + 0.01, at);
    for (const m of r.svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" font-size="([\d.]+)" style="font-family:'([^']+)';font-weight:(\d+)"[^>]*?(?:text-anchor="(\w+)")?>([^<]*)</g)) { const [, x, y, z, fam, wt, anc, t] = m, w = L.width(t.replace(/&amp;/g, '&'), fam[0] + '' === 'B' && /Shoulders/.test(fam) ? (wt === '900' ? 'd9' : 'd8') : wt === '700' ? 'b7' : 'b5', z / 100), a = x / 100 - (anc === 'middle' ? w / 2 : anc === 'end' ? w : 0); assert.ok(a >= -0.05 && a + w <= p.lw + 0.1, `${at}: "${t}" tràn ngang ${a.toFixed(2)}..${(a + w).toFixed(2)}`); assert.ok(y / 100 <= p.lh && y / 100 - (z / 100) * 0.7 >= -0.05, `${at}: "${t}" tràn dọc`); if (/Shoulders/.test(fam) || wt === '700') { const q = barsOf(r.svg).bars, bx = Math.min(...q.map((b) => b.x)), bX = Math.max(...q.map((b) => b.x + b.w)), by = Math.min(...q.map((b) => b.y)), bY = Math.max(...q.map((b) => b.y + b.h)); assert.ok(a >= bX || a + w <= bx || y / 100 <= by + 0.02 || y / 100 - z / 125 >= bY, `${at}: "${t}" đè lên vạch`); } }
    for (const x of r.issues) assert.ok(['cut', 'thin', 'old'].includes(x.id), at + x.msg);
  }
});
test('vạch mỏng hơn 0,25 mm thì cảnh báo, kèm bề rộng tem cần có; làm đúng gợi ý là hết', () => {
  const long = it({ code: 'LO-HANG-2027-AB-000123' }), r = L.render(long, opt({ w: 38.1, h: 21.2 })), t = r.issues.find((x) => x.id === 'thin'); assert.ok(t); assert.ok(r.code.module < 0.25); assert.match(t.msg, /máy quét khó đọc/); assert.ok(t.fixes.some((f) => f.do === 'qr'));
  assert.ok(!L.render(long, opt({ w: t.need, h: 21.2 })).issues.some((x) => x.id === 'thin')); assert.ok(!L.render(it({ code: '2000000000015' }), opt({ w: 35, h: 22 })).issues.some((x) => x.id === 'thin'));
});
test('máy in nhiệt: vạch là bội số nguyên của hạt mực', () => {
  for (const dpi of [203, 300]) { const r = L.render(it({ code: '2000000000015' }), opt({ w: 50, h: 30, dpi })), dots = r.code.module / (25.4 / dpi); near(dots, Math.round(dots), 1e-6); assert.ok(r.code.module >= 0.25); assert.equal(decode(r.svg).text, '2000000000015'); }
});
test('mã lạ: có dấu, sai số kiểm tra, thiếu số, Excel viết tắt, mã trống', () => {
  let r = C.resolveCode({ code: 'Nước mắm 01' }, 'auto'); assert.equal(r.sym, null); assert.match(r.issues[0].msg, /chữ có dấu tiếng Việt/); assert.deepEqual(r.issues[0].fixes.map((f) => f.do), ['internal', 'qr']);
  r = C.resolveCode({ code: '4006381333932' }, 'auto'); assert.equal(r.sym.type, 'code128'); assert.equal(r.issues[0].fixes[0].value, '4006381333931'); assert.equal(C.resolveCode({ code: '4006381333932' }, 'ean13').sym, null);
  r = C.resolveCode({ code: '400638133393' }, 'auto'); assert.equal(r.issues[0].fixes[0].value, '4006381333931'); assert.match(C.resolveCode({ code: '8.93456E+12' }, 'auto').issues[0].msg, /Excel đã viết tắt/); assert.deepEqual(C.resolveCode({ code: '' }, 'auto').issues, []);
  assert.equal(C.resolveCode({ code: '4006 3813 3393 1' }, 'auto').sym.type, 'ean13'); assert.equal(C.resolveCode({ code: 'ABC' }, 'none').sym, null); assert.match(C.resolveCode({ code: 'x'.repeat(60) }, 'auto').issues[0].msg, /quá dài/); assert.match(C.resolveCode({ code: 'ệ'.repeat(4000), kind: 'qr' }, 'auto').issues[0].msg, /QR/);
});
test('mã nội bộ: đầu 20 đến 29, số kiểm tra đúng, không trùng mã đang có', () => {
  const a = C.internalCodes(['2000000000015', 'ABC'], 3); assert.deepEqual(a.map((c) => c.slice(0, 12)), ['200000000002', '200000000003', '200000000004']); a.forEach((c) => assert.ok(B.validEan(c))); assert.ok(C.internalCodes([], 1, '29')[0].startsWith('29')); assert.ok(C.internalCodes([], 1, '89')[0].startsWith('20')); assert.equal(new Set(C.internalCodes([], 500)).size, 500);
});
test('đọc giá kiểu người Việt gõ', () => {
  const t = { '18.500đ': 18500, '18,5k': 18500, '1tr2': 1200000, '1tr25': 1250000, '25 000 ₫': 25000, '1.250.000,00': 1250000, '1,250,000': 1250000, 99000: 99000, '35n': 35000, '0': 0, '1,2tr': 1200000 }; for (const k in t) assert.equal(C.parsePrice(k), t[k], k); for (const k of ['', 'Liên hệ', '-5000', '18.5', '1.2.3', 'k', null]) assert.equal(C.parsePrice(k), null, String(k)); assert.equal(C.money(1250000), '1.250.000'); assert.equal(C.discount(125000, 139000), 10); assert.equal(C.discount(5, 4), 0);
});
test('đoán cột: tiêu đề tiếng Việt, hai cột giá, cột giá vốn không bao giờ bị in', () => {
  let g = C.autoMap([['Cửa hàng Mẫu'], [], ['STT', 'Mã hàng', 'Mã vạch', 'Tên hàng hóa', 'ĐVT', 'Giá vốn', 'Giá bán', 'Giá khuyến mãi', 'Tồn kho', 'SL tem', 'HSD'], [1, 'A1', '2000000000015', 'Kẹo', 'gói', 5000, 9000, 7000, 80, 3, '01/01/2028']]); assert.equal(g.header, 2); assert.deepEqual(g.map, { qty: 9, price: 7, code: 2, name: 3, unit: 4, hsd: 10, old: 6 });
  g = C.autoMap([['ten sp', 'GIA'], ['Kẹo', '9000']]); assert.deepEqual(g, { header: 0, map: { name: 0, price: 1 } });
  g = C.autoMap([['Kẹo dừa sáp', '2000000000015', '15000', '12000', '3'], ['Bánh tráng nướng', '2000000000022', '30000', '25000', '2']]); assert.equal(g.header, -1); assert.deepEqual(g.map, { code: 1, name: 0, price: 3, old: 2, qty: 4 });
});
test('nhập từ .xlsx thật và .csv thật ra cùng một danh sách', async () => {
  const rows = [['Tên hàng', 'Giá bán', 'Mã vạch', 'Đơn vị', 'Số lượng tem', 'Hạn sử dụng'], ['Gạo thơm', 125000, '2000000000022', 'túi 5 kg', 2, '20/12/2027'], ['', '', '', '', '', ''], ['Tổng cộng', 125000, '', '', '', '']]; const read = async (buf, n) => { const t = await X.readTable(buf, n), g = C.autoMap(t); return C.rowsToItems(t, g.header, g.map); };
  const a = await read(X.writeXlsx(rows, 'x'), 'a.xlsx'), b = await read(new TextEncoder().encode(X.toCsv(rows)), 'a.csv'); for (const r of [a, b]) { assert.equal(r.items.length, 1); assert.equal(r.skipped, 1); const i = r.items[0]; assert.deepEqual([i.name, i.price, i.code, i.unit, i.qty, i.note], ['Gạo thơm', '125.000', '2000000000022', 'túi 5 kg', 2, 'HSD 20/12/2027']); }
  assert.equal(C.rowsToItems(Array.from({ length: 6000 }, (_, i) => ['Hàng ' + i]), -1, { name: 0 }).over, 1000);
});
test('mọi khổ giấy có sẵn: vị trí ô đúng tới 0,01 mm, cân giữa tờ, không tràn', () => {
  for (const p of C.PAPERS) { assert.deepEqual(C.checkPaper(p), [], p.id); const z = C.slot(p, C.perSheet(p) - 1); near(z.x + z.w, p.ml + p.cols * p.lw + (p.cols - 1) * p.gx, 0.0051); assert.ok(z.x + z.w <= p.pw + 0.01 && z.y + z.h <= p.ph + 0.01); near(p.ml, p.pw - z.x - z.w, 0.011, p.id + ' lệch ngang'); near(p.mt, p.ph - z.y - z.h, 0.011, p.id + ' lệch dọc'); }
  const p = C.preset('a4-21'); assert.deepEqual(C.slot(p, 0), { x: 7.25, y: 15.15, w: 63.5, h: 38.1, c: 0, r: 0 }); assert.deepEqual(C.slot(p, 11), { x: 139.25, y: 129.45, w: 63.5, h: 38.1, c: 2, r: 3 }); assert.match(C.checkPaper(Object.assign({}, p, { lw: 70 }))[0].msg, /tràn khỏi mép phải 12,25 mm/); assert.match(C.checkPaper(Object.assign({}, p, { cols: 2.5 }))[0].msg, /số nguyên/); assert.match(C.checkPaper(Object.assign({}, p, { lh: NaN }))[0].msg, /cần là một số/);
});
test('xếp tem: bỏ ô đã bóc, số tờ, số tem còn trống', () => {
  const p = C.preset('a4-21'), one = (n) => [it({ qty: n })]; let r = C.plan(one(21), p, []); assert.deepEqual([r.total, r.sheets, r.left], [21, 1, 0]); r = C.plan(one(21), p, [0]); assert.deepEqual([r.sheets, r.left], [2, 20]); assert.equal(r.pages[0][0].slot, 1); r = C.plan(one(24), p, [0, 1, 2]); assert.deepEqual([r.total, r.sheets, r.left], [24, 2, 15]);
  r = C.plan(one(3), p, [1, 3]); assert.deepEqual(r.pages[0].map((x) => x.slot), [0, 2, 4]); assert.deepEqual(r.taken, [0, 1, 2, 3, 4]); assert.equal(r.left, 16); r = C.plan(one(2), p, Array.from({ length: 21 }, (_, i) => i)); assert.equal(r.sheets, 1); assert.equal(r.pages[0].length, 0); assert.deepEqual(r.pages[1].map((x) => x.slot), [0, 1]);
  r = C.plan([it({ qty: 2 }), C.item({ qty: 5 }), it({ qty: 0 }), it({ qty: 1 })], p, [99, -1, 0.5]); assert.deepEqual(r.pages[0].map((x) => [x.i, x.k]), [[0, 0], [0, 1], [3, 0]]); assert.equal(C.plan([it({ qty: 9999 })], p, []).capped, true); assert.equal(C.plan([], p, []).sheets, 0);
});
test('căn máy in: máy lệch và co giãn thế nào, đo xong in lại cũng trúng', () => {
  const t = C.testSpec(C.preset('a4-21')); assert.deepEqual(t, { cx: 20, cy: 20, rx: 150, ry: 150 }); let cal = C.NOCAL; const k = [0.987, 1.006], d = [1.4, -0.8], hit = (c, x, y) => [k[0] * (c.sx * x + c.ox) + d[0], k[1] * (c.sy * y + c.oy) + d[1]];
  for (let round = 0; round < 2; round++) { const m = hit(cal, 20, 20), r = C.calibrate(t, cal, { cx: m[0], cy: m[1], rx: k[0] * cal.sx * 150, ry: k[1] * cal.sy * 150 }); assert.deepEqual(r.errs, []); cal = r.cal; for (const [x, y] of [[0, 0], [7.25, 15.15], [202.75, 281.85]]) { const q = hit(cal, x, y); near(q[0], x, 0.01); near(q[1], y, 0.01); } }
  assert.match(C.calibrate(t, null, { cx: 20, cy: 20, rx: 120, ry: 150 }).errs[0].msg, /tỷ lệ 100%/); assert.match(C.calibrate(t, null, { cx: NaN, cy: 20, rx: 150, ry: 150 }).errs[0].msg, /gõ số đo/);
});
test('trang in: đúng khổ mm, đúng vị trí ô, áp mức căn, trang thử có thước', () => {
  const p = C.preset('a4-21'), pl = C.plan([it({ qty: 2 })], p, [0]), s = L.sheetSvg(p, pl.pages[0], () => '<g/>', { sx: 1.01, sy: 0.99, ox: -0.5, oy: 1.25 }, true); assert.match(s, /width="210mm" height="297mm" viewBox="0 0 21000 29700"/); assert.match(s, /matrix\(1.01 0 0 0.99 -50 125\)/); assert.match(s, /<svg x="7325" y="1515" width="6350" height="3810"/); assert.match(s, /stroke="#888"/);
  assert.match(L.pageCss(p), /@page\{size:210mm 297mm;margin:0\}/); assert.match(L.pageCss(C.preset('r-35-3')), /size:110mm 22mm/); const t = L.testSvg(p); assert.equal((t.match(/stroke-dasharray/g) || []).length, 21); assert.match(t, /M2000 2000L17000 2000/); assert.ok(L.testSvg(C.preset('r-35-3')).includes('M500 500L4500 500'));
});
test('tên dài: thu nhỏ, rồi xuống dòng, cùng lắm mới cắt và báo', () => {
  const big = { font: 'd8', w: 40, h: 14, max: 7, min: 2, lines: 2 }; let f = L.fit('Kẹo dừa', big); assert.deepEqual([f.size, f.lines.length, f.cut], [7, 1, false]); f = L.fit('Bánh quy bơ hộp thiếc vị trà', big); assert.equal(f.lines.length, 2); assert.equal(f.cut, false); assert.equal(f.lines.join(' '), 'Bánh quy bơ hộp thiếc vị trà');
  f = L.fit('Nước rửa chén '.repeat(20), big); assert.equal(f.cut, true); assert.ok(f.lines.at(-1).endsWith('…')); f.lines.forEach((l) => assert.ok(L.width(l, 'd8', f.size) <= 40.01)); assert.ok(L.fit('Gạo ngon 5 kg', { font: 'd8', w: 12, h: 30, max: 6, min: 2, lines: 4 }).lines.some((l) => /5\u00a0kg/.test(l)));
  assert.match(L.render(it({ name: 'Tên rất dài '.repeat(16) }), opt({ w: 35, h: 22 })).issues[0].msg, /Tên hàng quá dài/); assert.deepEqual(L.fit('', big).lines, []); assert.equal(L.fit('X'.repeat(120), big).cut, true);
});
test('chỉ mực đen: không còn màu nào; HTML trong tên chỉ là chữ', () => {
  for (const [tpl] of C.TEMPLATES) { const s = L.render(it({ old: '99.000', note: 'HSD 01/01/2028', unit: 'cái', code: 'A1' }), opt({ tpl, mono: true })).svg, cols = new Set([...s.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1])); for (const c of cols) assert.ok(['#000', '#fff', 'none'].includes(c), tpl + c); } assert.ok(!L.render(it({ name: '<img src=x onerror=alert(1)>' }), opt()).svg.includes('<img'));
});
test('khôi phục: nhận bản sao lưu đúng, từ chối file lạ, lọc giá trị xấu', () => {
  const s = C.sample(); s.cal.sheet = { sx: 1.01, sy: 1, ox: 0.5, oy: 0 }; assert.deepEqual(C.restore(JSON.parse(JSON.stringify(s))), s); for (const x of [null, [], {}, { v: 2, items: [] }, 'x']) assert.throws(() => C.restore(x), /không phải file sao lưu/);
  const b = C.restore({ v: 1, items: [{ id: '"><b>', name: 5, qty: -3 }, null, { id: 'a' }, { id: 'a' }], paper: { pw: 1e9 }, tpl: 'zz', used: [0, 'x', 500], cal: { sheet: { sx: 9 } } }); assert.equal(b.items.length, 3); assert.equal(new Set(b.items.map((x) => x.id)).size, 3); assert.match(b.items[0].id, /^\w+$/); assert.equal(b.items[0].qty, 0); assert.equal(b.paper.id, 'a4-21'); assert.equal(b.tpl, 'ke'); assert.deepEqual(b.used, [0]); assert.equal(b.cal.sheet.sx, 1);
});
test('hình học bóc tem: hai phần ghép lại đúng diện tích con tem', () => {
  const area = (p) => Math.abs(p.reduce((a, q, i) => { const n = p[(i + 1) % p.length]; return a + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2; for (const s of [0, 5, 30, 60, 90]) { const f = P.fold(120, 70, s); assert.equal(f.face.length, 6); assert.equal(f.flap.length, 6); near(area(f.face) + area(f.flap), 8400, 0.01); }
});
test('dữ liệu mẫu: 24 tem, 2 tờ, mã nội bộ, không cảnh báo', () => {
  const s = C.sample(), p = C.plan(s.items, s.paper, s.used); assert.deepEqual([p.total, p.sheets, p.left], [24, 2, 15]); for (const x of s.items) { assert.ok(/^20/.test(x.code) || x.code === 'KL-0042'); assert.deepEqual(L.render(x, opt()).issues, [], x.name); } assert.ok(V.matrix('x').length);
});
test('500 mặt hàng dựng xong trong thời gian ngắn', () => { const t = Date.now(); for (let i = 0; i < 500; i++) L.render(it({ name: 'Bánh quy bơ hộp thiếc Trung thu số ' + i, code: 'SP-' + i, old: '99.000' }), opt()); assert.ok(Date.now() - t < 3000, Date.now() - t + ' ms'); console.log('500 tem:', Date.now() - t, 'ms'); });
