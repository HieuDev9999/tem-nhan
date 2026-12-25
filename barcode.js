/* barcode.js: tự tính mã EAN-13, EAN-8, Code 128 thành dãy vạch. Không phụ thuộc gì. MIT.
   Đơn vị ở đây là "môđun": bề ngang của vạch mảnh nhất. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TemBarcode = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // ---------- EAN ----------
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map((s) => s.replace(/./g, (c) => (c === '1' ? '0' : '1')));
  const G = R.map((s) => s.split('').reverse().join(''));
  const FIRST = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  /** Số kiểm tra cho dãy số chưa có số cuối (12 số với EAN-13, 7 số với EAN-8). */
  function checkDigit(body) {
    let s = 0; for (let i = 0; i < body.length; i++) s += +body[body.length - 1 - i] * (i % 2 ? 1 : 3);
    return String((10 - (s % 10)) % 10);
  }
  const validEan = (c) => /^(\d{8}|\d{13})$/.test(c) && checkDigit(c.slice(0, -1)) === c.slice(-1);
  function ean13(c) {
    if (!/^\d{13}$/.test(c) || !validEan(c)) throw new Error('Mã EAN-13 cần 13 số và đúng số kiểm tra');
    const p = FIRST[+c[0]]; let b = '101';
    for (let i = 1; i <= 6; i++) b += (p[i - 1] === 'L' ? L : G)[+c[i]];
    b += '01010'; for (let i = 7; i <= 12; i++) b += R[+c[i]];
    return { type: 'ean13', text: c, bits: b + '101', quiet: [11, 7], guards: [[0, 3], [45, 50], [92, 95]] };
  }
  function ean8(c) {
    if (!/^\d{8}$/.test(c) || !validEan(c)) throw new Error('Mã EAN-8 cần 8 số và đúng số kiểm tra');
    let b = '101'; for (let i = 0; i < 4; i++) b += L[+c[i]]; b += '01010'; for (let i = 4; i < 8; i++) b += R[+c[i]];
    return { type: 'ean8', text: c, bits: b + '101', quiet: [7, 7], guards: [[0, 3], [31, 36], [64, 67]] };
  }
  // ---------- Code 128 ----------
  const W = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112').split(' ');
  const inA = (c) => c < 96, inB = (c) => c >= 32 && c < 128, valA = (c) => (c < 32 ? c + 64 : c - 32), valB = (c) => c - 32;
  const START = { A: 103, B: 104, C: 105 }, SWITCH = { A: 101, B: 100, C: 99 }, SHIFT = 98;
  /** Dãy ký hiệu ngắn nhất cho một chuỗi ASCII: quy hoạch động trên ba bộ A, B, C (có tính cả phím Shift). */
  function code128Symbols(text) {
    if (!text) throw new Error('Mã trống');
    if (/[^\x00-\x7f]/.test(text)) throw new Error('Mã vạch chỉ nhận chữ không dấu và số');
    const n = text.length, ch = [...text].map((c) => c.charCodeAt(0)), digit = (i) => i < n && ch[i] >= 48 && ch[i] <= 57;
    // best[i][s] = {cost, out, next, set}: cách rẻ nhất để viết nốt từ vị trí i khi đang ở bộ s
    const best = Array.from({ length: n + 1 }, () => ({})); for (const s of 'ABC') best[n][s] = { cost: 0 };
    for (let i = n - 1; i >= 0; i--) {
      const put = (s, o) => { const b = best[i][s]; if (o.next.cost !== undefined && (!b || o.syms.length + o.next.cost < b.cost)) best[i][s] = { cost: o.syms.length + o.next.cost, syms: o.syms, to: o.to, i: o.i }; };
      const go = (s, syms, j, to) => put(s, { syms, next: best[j][to] || {}, i: j, to });
      if (inA(ch[i])) { go('A', [valA(ch[i])], i + 1, 'A'); go('B', [SHIFT, valA(ch[i])], i + 1, 'B'); }
      if (inB(ch[i])) { go('B', [valB(ch[i])], i + 1, 'B'); go('A', [SHIFT, valB(ch[i])], i + 1, 'A'); }
      if (digit(i) && digit(i + 1)) go('C', [(ch[i] - 48) * 10 + ch[i + 1] - 48], i + 2, 'C');
      const was = Object.assign({}, best[i]);
      for (const s of 'ABC') for (const t of 'ABC') if (s !== t && was[t] && (!best[i][s] || was[t].cost + 1 < best[i][s].cost)) best[i][s] = { cost: was[t].cost + 1, syms: [SWITCH[t]], to: t, i };
    }
    let set = 'B'; for (const s of 'CA') if (best[0][s] && (!best[0][set] || best[0][s].cost < best[0][set].cost)) set = s;
    const out = [START[set]]; let i = 0; while (i < n) { const b = best[i][set]; out.push(...b.syms); i = b.i; set = b.to; }
    let sum = out[0]; for (let k = 1; k < out.length; k++) sum += k * out[k];
    out.push(sum % 103, 106); return out;
  }
  function code128(text) {
    const syms = code128Symbols(text); let bits = '';
    for (const s of syms) [...W[s]].forEach((w, i) => { bits += (i % 2 ? '0' : '1').repeat(+w); });
    return { type: 'code128', text, bits, quiet: [10, 10], guards: [], symbols: syms };
  }
  /** Gộp các ô 1 liền nhau thành vạch: [[vị trí, bề ngang], ...] */
  function bars(bits) { const o = []; let i = 0; while (i < bits.length) { if (bits[i] === '1') { let w = 1; while (bits[i + w] === '1') w++; o.push([i, w]); i += w; } else i++; } return o; }
  return { checkDigit, validEan, ean13, ean8, code128, code128Symbols, bars };
});
