/* labels.js: dàn trang từng con tem thành SVG. Cùng một chuỗi SVG dùng cho màn hình, bản in và kiểm thử. MIT.
   Tính bằng mm, khi ghi ra SVG thì nhân 100 (viewBox tính bằng phần trăm mm) để trình duyệt không làm tròn chữ nhỏ. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./core.js'), require('./barcode.js'), require('./lib/metrics.js')); else root.TemLabels = make(root.TemNhanCore, root.TemBarcode, root.TemMetrics); })(typeof self !== 'undefined' ? self : this, function (C, BC, METRICS) {
  'use strict';
  const RED = '#e3201b', YELLOW = '#ffd21a', BLACK = '#000', WHITE = '#fff';
  const FONT = { d9: ["'Big Shoulders Display'", 900], d8: ["'Big Shoulders Display'", 800], b5: ["'Be Vietnam Pro'", 500], b7: ["'Be Vietnam Pro'", 700] };
  const CAP = { d9: 0.8, d8: 0.8, b5: 0.7, b7: 0.7 }, LEAD = { d9: 1.1, d8: 1.1, b5: 1.3, b7: 1.3 };
  const TALL = /[ẤẦẨẪẮẰẲẴẾỀỂỄỐỒỔỖỚỜỞỠỨỪỬỮ]/, HIGH = /[ÀÁẢÃÈÉẺẼÌÍỈĨÒÓỎÕÙÚỦŨỲÝỶỸÂĂÊÔấầẩẫắằẳẵếềểễốồổỗ]/, DEEP = /[gjpqyạậặẹệịọộợụựỵ,;()]/i;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const u = (n) => String(Math.round(n * 1e4) / 100), clamp = C.clamp;

  // ---------- Đo và dàn chữ ----------
  function width(s, font, size) { const m = METRICS[font]; let w = 0; for (const c of s) { const v = m.get(c); w += v != null ? v : c.codePointAt(0) > 0x2e80 ? 1000 : 640; } return (w / 1000) * size * 1.006; }
  const rise = (s, font) => (TALL.test(s) ? 1.17 : HIGH.test(s) ? 1.0 : CAP[font] + 0.02), drop = (s) => (DEEP.test(s) ? 0.23 : 0.03);
  // "500 ml", "5 kg" không bị tách hai dòng.
  const glue = (s) => s.replace(/(\d) (?=(ml|l|lít|g|kg|gr|cm|mm|m|%|cái|gói|chai|hộp|túi|viên|độ|người|đồng)(?![\p{L}\d]))/giu, '$1\u00a0');
  function wrap(text, font, size, w, breakWords) {
    const lines = []; let cur = '';
    for (let word of text.split(' ')) {
      const t = cur ? cur + ' ' + word : word; if (width(t, font, size) <= w) { cur = t; continue; }
      if (cur) { lines.push(cur); cur = ''; }
      if (width(word, font, size) > w) { if (!breakWords) return null; let part = ''; for (const ch of word) { if (part && width(part + ch, font, size) > w) { lines.push(part); part = ch; } else part += ch; } word = part; }
      cur = word;
    }
    if (cur) lines.push(cur); return lines;
  }
  const tall = (lines, font, size) => size * (rise(lines[0], font) + drop(lines[lines.length - 1]) + (lines.length - 1) * LEAD[font]);
  /** Vừa chữ vào ô w × h: thu nhỏ trước, rồi xuống dòng, cuối cùng mới cắt bớt bằng dấu ba chấm (cut = true). */
  function fit(text, o) {
    const font = o.font, max = o.max, min = Math.min(o.min || 2.1, max), n = o.lines || 1, w = o.w, h = o.h; text = glue(C.tidy(text)); if (!text) return { size: 0, lines: [], cut: false, h: 0, font };
    const ok = (lines, size) => lines && lines.length <= n && tall(lines, font, size) <= h + 1e-6, steps = 26, at = (i) => max * Math.pow(min / max, i / steps), give = (lines, size, cut) => ({ size, lines, cut: !!cut, h: tall(lines, font, size), font });
    for (let i = 0; i <= steps && at(i) >= max * (n > 1 ? 0.74 : 0); i++) if (width(text, font, at(i)) <= w && ok([text], at(i))) return give([text], at(i));
    for (const breakWords of o.whole ? [false] : [false, true]) for (let i = 0; i <= steps; i++) {
      const size = at(i), lines = wrap(text, font, size, w, breakWords); if (!ok(lines, size)) continue;
      // Chia đều các dòng: thu hẹp dần khung cho tới khi phải thêm dòng.
      if (lines.length > 1 && !breakWords) { let a = w * 0.4, b = w; for (let k = 0; k < 9; k++) { const c = (a + b) / 2, l = wrap(text, font, size, c, false); if (l && l.length <= lines.length) b = c; else a = c; } return give(wrap(text, font, size, b, false) || lines, size); }
      return give(lines, size);
    }
    const all = wrap(text, font, min, w, true); let k = Math.min(n, all.length); while (k > 1 && tall(all.slice(0, k), font, min) > h) k--;
    const lines = all.slice(0, k); let last = lines[k - 1]; while (last && width(last + '…', font, min) > w) last = last.slice(0, -1).trimEnd(); lines[k - 1] = last + '…'; return give(lines, min, true);
  }

  // ---------- Bút vẽ ----------
  function pen(w, h, mono) {
    const out = [], warn = [], codes = [];
    const g = {
      w, h, mono, out, warn, codes, red: mono ? BLACK : RED, yellow: mono ? WHITE : YELLOW,
      rect(x, y, a, b, fill, r, stroke, sw) { out.push(`<rect x="${u(x)}" y="${u(y)}" width="${u(a)}" height="${u(b)}"${r ? ` rx="${u(r)}"` : ''} fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${u(sw)}"` : ''}/>`); },
      text(s, x, y, size, font, fill, anchor) { if (s) out.push(`<text x="${u(x)}" y="${u(y)}" font-size="${u(size)}" style="font-family:${FONT[font][0]};font-weight:${FONT[font][1]}" fill="${fill || BLACK}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(s)}</text>`); },
      block(f, x, y, fill, anchor) { if (!f.lines.length) return y; let b = y + f.size * rise(f.lines[0], f.font); f.lines.forEach((l, i) => g.text(l, x, b + i * f.size * LEAD[f.font], f.size, f.font, fill, anchor)); return y + f.h; },
      cutNote(f, what) { if (f.cut) warn.push({ id: 'cut', level: 'warn', msg: `${what} quá dài nên bị cắt bớt trên tem này. Rút ngắn, hoặc chọn tem to hơn.` }); return f; },
    };
    return g;
  }
  /** Bề ngang môđun: vừa chỗ, không quá to; máy in nhiệt thì làm tròn theo hạt để vạch đều nhau. */
  function moduleSize(space, modules, max, dot) { let x = Math.min(max, space / modules); if (dot) { const k = Math.floor(x / dot + 1e-6); if (k >= 2) x = k * dot; } return x; }
  /** Vẽ mã trong ô, nằm sát đáy. align: start | middle | end. Trả ô đã dùng. */
  function drawCode(g, sym, x, y, w, h, align, o) {
    o = o || {}; const put = (used) => (align === 'end' ? x + w - used : align === 'middle' ? x + (w - used) / 2 : x);
    if (sym.type === 'qr') {
      const n = sym.m.length, q = 4, X = moduleSize(Math.min(w, h), n + q * 2, o.maxX || 0.9, o.dot), side = X * (n + q * 2), x0 = put(side), y0 = o.mid ? y + (h - side) / 2 : y + (h - side); let d = '';
      if (o.plate) g.rect(x0, y0, side, side, WHITE);
      sym.m.forEach((row, r) => { for (let c = 0; c < n; c++) if (row[c]) { let k = 1; while (c + k < n && row[c + k]) k++; const a = x0 + (c + q) * X, b = y0 + (r + q) * X; d += `M${u(a)} ${u(b)}h${u(k * X)}v${u(X * 1.02)}h-${u(k * X)}z`; c += k - 1; } });
      g.out.push(`<path data-code="qr" fill="#000" d="${d}"/>`); g.codes.push({ type: 'qr', module: X, x: x0, y: y0, w: side, h: side, need: Math.min(g.w, g.h) * (C.MIN_MODULE / X) }); return { x: x0, y: y0, w: side, h: side };
    }
    const M = sym.bits.length + sym.quiet[0] + sym.quiet[1], ean = sym.type !== 'code128', X = moduleSize(w, M, ean ? 0.36 : 0.42, o.dot), used = X * M, x0 = put(used), bx = x0 + sym.quiet[0] * X;
    const fs = ean ? clamp(X * 9, 1.9, h * 0.36) : clamp(Math.min(h * 0.2, used * 0.075), 1.9, 3.1), hh = Math.min(h, o.maxH || 20), y0 = y + h - hh, bot = y0 + hh - fs * (CAP.b5 + 0.24), gl = ean ? Math.min(5 * X, fs * 0.45) : 0;
    if (o.plate) g.rect(x0, y0 - 0.8, used, hh + 1.2, WHITE, 0.6);
    let d = ''; for (const [i, k] of BC.bars(sym.bits)) { const deep = sym.guards.some(([a, b]) => i >= a && i < b), a = bx + i * X; d += `M${u(a)} ${u(y0)}h${u(k * X)}v${u(bot + (deep ? gl : 0) - y0)}h-${u(k * X)}z`; }
    g.out.push(`<path data-code="${sym.type}" fill="#000" d="${d}"/>`);
    const base = y0 + hh - fs * 0.04;
    if (ean) { const at = (c, m) => g.text(c, bx + m * X, base, fs, 'b5', BLACK, 'middle'), t = sym.text; if (t.length === 13) { g.text(t[0], bx - 2.5 * X, base, fs, 'b5', BLACK, 'end'); for (let i = 0; i < 6; i++) { at(t[i + 1], 3 + 7 * i + 3.5); at(t[i + 7], 50 + 7 * i + 3.5); } } else for (let i = 0; i < 4; i++) { at(t[i], 3 + 7 * i + 3.5); at(t[i + 4], 36 + 7 * i + 3.5); } }
    else { const f = fit(sym.text, { font: 'b5', w: used, h: fs * 1.3, max: fs, min: 1.6 }); g.text(f.lines[0], x0 + used / 2, base, f.size, 'b5', BLACK, 'middle'); }
    g.codes.push({ type: sym.type, module: X, x: x0, y: y0, w: used, h: hh, bars: bot - y0, need: g.w + M * (C.MIN_MODULE - X) }); return { x: x0, y: y0, w: used, h: hh };
  }
  /** Khối giá: số to, bên phải là ₫ ở trên và đơn vị ở dưới. Trả {w, h}. */
  function drawPrice(g, it, x, y, w, h, o) {
    o = o || {}; const n = C.parsePrice(it.price), fill = o.fill || g.red, unit = o.unit === false ? '' : it.unit, oldN = o.old === false ? null : C.parsePrice(it.old), hasOld = oldN != null && n != null && oldN > n, put = (used) => (o.align === 'middle' ? x + (w - used) / 2 : o.align === 'end' ? x + w - used : x);
    if (!it.price) return { w: 0, h: 0, x, y };
    if (n == null) { const f = g.cutNote(fit(it.price, { font: 'd8', w, h, max: Math.min(h * 0.9, w * 0.3, 14), min: 2.4, lines: 2 }), 'Dòng giá'); const used = Math.max(...f.lines.map((l) => width(l, f.font, f.size))); g.block(f, put(used), y + (h - f.h) * (o.valign === 'bottom' ? 1 : 0.5), fill); return { w: used, h: f.h, x: put(used), y }; }
    const oh = hasOld && !o.inline ? clamp(h * 0.24, 2.2, 6) : 0, s = C.money(n), wn = width(s, 'd9', 1), wd = width('₫', 'd9', 1) * 0.46, uf0 = unit ? width(unit, 'b5', 1) : 0;
    let size = Math.min((h - oh) / 0.8, w / (wn + 0.05 + wd), o.max || 60), us = 0, uf = null, gap = 0;
    const inline = hasOld && o.inline, os0 = 0.42, inW = inline ? width(C.money(oldN) + ' ₫', 'd8', os0) + 0.16 : 0;
    if (inline) size = Math.min(h / 0.8, w / (wn + 0.05 + wd + inW), o.max || 60);
    if (unit) for (let k = 0, top = size; k < 34; k++, size *= 0.965) { // số càng to càng tốt, miễn đơn vị đứng cạnh vẫn đọc được
      us = clamp(size * 0.24, 1.9, 4.6); uf = fit(unit, { font: 'b5', w: Math.max(1, w - (wn + inW) * size - size * 0.05), h: Math.max(size * 0.44, 2.1), max: us, min: 1.6, lines: 2, whole: k < 33 }); if (!uf.cut && (uf.size >= us * 0.8 || size < top * 0.7)) break; if (size < top * 0.62) { uf = fit(unit, { font: 'b5', w: Math.max(1, w - (wn + inW) * size - size * 0.05), h: 2.4, max: 1.8, min: 1.6 }); g.cutNote(uf, 'Đơn vị'); break; } if (k === 33) g.cutNote(uf, 'Đơn vị');
    }
    gap = size * 0.05; const uw = uf ? Math.max(...uf.lines.map((l) => width(l, 'b5', uf.size))) : 0, used = (wn + inW) * size + gap + Math.max(wd * size, uw), H = size * 0.8, tot = H + oh, y0 = y + (h - tot) * (o.valign === 'top' ? 0 : o.valign === 'bottom' ? 1 : 0.5), left = put(used), x0 = left + inW * size;
    if (hasOld) strike(g, oldN, left, y0 + (inline ? tot : oh / 1.15), inline ? os0 * size : oh / 1.15 / 0.8, o.oldFill);
    const base = y0 + tot; g.text(s, x0, base, size, 'd9', fill); g.text('₫', x0 + wn * size + gap, base - H + size * 0.46 * 0.8, size * 0.46, 'd9', fill);
    if (uf) uf.lines.forEach((l, i) => g.text(l, x0 + wn * size + gap, base - (uf.lines.length - 1 - i) * uf.size * 1.15, uf.size, 'b5', o.unitFill || BLACK));
    return { w: used, h: tot, x: left, y: y0 };
  }
  /** Giá gốc gạch ngang, y là chân chữ. Trả bề ngang. */
  function strike(g, n, x, y, z, fill) { const t = C.money(n) + ' ₫', w = width(t, 'd8', z); g.text(t, x, y, z, 'd8', fill || BLACK); g.rect(x - z * 0.07, y - z * 0.43, w + z * 0.14, Math.max(0.18, z * 0.055), fill || BLACK); return w; }
  const RATIO = 2.1, modules = (sym) => (sym.type === 'qr' ? sym.m.length + 8 : sym.bits.length + sym.quiet[0] + sym.quiet[1]);
  // Tem dẹt thì mã đứng bên phải; tem thường thì mã nằm dưới để giá được cả bề ngang.
  const isWide = (g, sym, share) => { const q = g.w / g.h; return sym.type === 'qr' ? q >= 1.15 : q >= RATIO && (g.w * share) / modules(sym) >= C.MIN_MODULE; };
  const dates = (note) => { const m = /(?:(hsd|nsx|exp)\s*:?\s*)?(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{1,2}[./]\d{4})/i.exec(note || ''); return m ? { key: (m[1] || 'HSD').toUpperCase(), val: m[2], rest: (note.slice(0, m.index) + note.slice(m.index + m[0].length)).replace(/^[\s;,.]+|[\s;,]+$/g, '').replace(/\s*;\s*;\s*/g, '; ') } : { key: '', val: '', rest: note || '' }; };
  const pad = (g) => clamp(Math.min(g.w, g.h) * 0.07, 1.5, 4);
  const wideCode = (g, p, iw, ih, sym) => (sym.type === 'qr' ? Math.min(ih, iw * 0.4, 34) : clamp(iw * 0.42, 28.5, 41));

  /** Dòng phụ trên giá: giá gốc gạch ngang bên trái, ghi chú bên phải. Trả y mới. */
  function meta(g, it, x, y, w, h, note) {
    const p = C.parsePrice(it.price), old = C.parsePrice(it.old), hasOld = p != null && old != null && old > p; if (!hasOld && !note) return y;
    const lh = clamp(h * 0.24, 2, 5.4), z = lh / 0.82; let used = 0; if (hasOld) used = strike(g, old, x, y + lh, z) + 1.4;
    if (note) { const nz = clamp(lh * 0.95, 1.9, 3.4), f = g.cutNote(fit(note, { font: 'b5', w: w - used, h: nz * 1.5, max: nz, min: 1.6 }), 'Ghi chú'); g.text(f.lines[0], hasOld ? x + w : x, y + lh - (lh - f.size * 0.7) * (hasOld ? 0 : 0.5), f.size, 'b5', BLACK, hasOld ? 'end' : ''); }
    return y + lh + clamp(h * 0.05, 0.5, 1.6);
  }
  function footNote(g, note, x, bottom, w, h) { const f = g.cutNote(fit(note, { font: 'b5', w, h, max: clamp(g.h * 0.07, 2, 3.4), min: 1.6, lines: 5 }), 'Ghi chú'); g.block(f, x, bottom - f.h, BLACK); }

  // ---------- Sáu mẫu tem ----------
  const T = {
    ke(g, it, sym, o) {
      const p = pad(g), iw = g.w - 2 * p, ih = g.h - 2 * p, side = sym && isWide(g, sym, 0.4), stack = sym && !side, ch = stack ? clamp(ih * 0.3, 6.2, 17) : 0, top = ih - ch - (stack ? clamp(ih * 0.03, 0.7, 2) : 0);
      const f = g.cutNote(fit(it.name, { font: 'd8', w: iw, h: it.price ? top * 0.42 : top, max: clamp(g.h * 0.19, 3.6, 12), min: 2.2, lines: g.h > 32 ? 3 : 2 }), 'Tên hàng'); let y = g.block(f, p, p);
      const rule = clamp(g.h * 0.014, 0.3, 0.9); y += clamp(ih * 0.03, 0.5, 2); if (it.name) { g.rect(p, y, iw, rule, BLACK); y += rule + clamp(ih * 0.045, 0.8, 2.6); }
      const bottom = p + top, cw = side ? wideCode(g, p, iw, bottom - y, sym) : 0; if (side) drawCode(g, sym, p + iw - cw, y, cw, bottom - y, 'end', { dot: o.dot, maxH: 24, maxX: 1.2 });
      let foot = null; if (stack) { const c = drawCode(g, sym, p * 0.4, g.h - p - ch, g.w - p * 0.8, ch, g.w - modules(sym) * 0.36 > 18 ? 'end' : 'middle', { dot: o.dot }), room = c.x - p - 1; if (room > 11 && it.note) foot = { w: room }; }
      const pw = iw - cw - (side ? clamp(g.w * 0.03, 1.5, 4) : 0); y = meta(g, it, p, y, pw, bottom - y, foot ? '' : it.note); if (foot) footNote(g, it.note, p, g.h - p, foot.w, ch);
      drawPrice(g, it, p, y, pw, bottom - y, { valign: side ? 'bottom' : 'middle', old: false });
    },
    giam(g, it, sym, o) {
      const m = g.h > 26 ? 0.9 : 0.6, p = m + pad(g) * 0.85, iw = g.w - 2 * p, ih = g.h - 2 * p, off = C.discount(C.parsePrice(it.price), C.parsePrice(it.old)), th = clamp(g.h * 0.23, 4.2, 17); g.rect(m, m, g.w - 2 * m, g.h - 2 * m, g.yellow, Math.max(1, o.r - m), g.mono ? BLACK : null, 0.5);
      const side = sym && isWide(g, sym, 0.4), stack = sym && !side, ch = stack ? clamp(ih * 0.29, 6, 16) : 0, top = ih - ch - (stack ? 1.8 : 0);
      let tw = 0; if (off) { const ts = th * 0.8, t = `−${off}%`, r = Math.max(1, o.r - m); tw = width(t, 'd9', ts) + th * 0.44; const tx = g.w - m - tw; g.out.push(`<path fill="${g.red}" d="M${u(tx)} ${u(m)}H${u(g.w - m - r)}a${u(r)} ${u(r)} 0 0 1 ${u(r)} ${u(r)}V${u(m + th)}H${u(tx + r)}a${u(r)} ${u(r)} 0 0 1 -${u(r)} -${u(r)}z"/>`); g.text(t, tx + tw / 2, m + th / 2 + ts * 0.4, ts, 'd9', WHITE, 'middle'); tw += 1.2 - (p - m); }
      const f = g.cutNote(fit(it.name, { font: 'd8', w: iw - tw, h: it.price ? Math.max(top * 0.42, off ? th - (p - m) : 0) : top, max: clamp(g.h * 0.16, 3.2, 9.5), min: 2, lines: g.h > 32 ? 3 : 2 }), 'Tên hàng'), y0 = Math.max(g.block(f, p, p), off ? m + th : 0) + clamp(ih * 0.035, 0.6, 2), bottom = p + top;
      const cw = side ? wideCode(g, p, iw, bottom - y0, sym) : 0; if (side) drawCode(g, sym, p + iw - cw, y0 + 0.8, cw, bottom - y0 - 1, 'end', { dot: o.dot, maxH: 24, plate: !g.mono });
      let foot = 0; if (stack) { const c = drawCode(g, sym, p * 0.6, g.h - p - ch, g.w - p * 1.2, ch, g.w - modules(sym) * 0.36 > 18 ? 'end' : 'middle', { dot: o.dot, plate: !g.mono }); foot = it.note && c.x - p - 1.5 > 11 ? c.x - p - 1.5 : 0; if (foot) footNote(g, it.note, p, g.h - p, foot, ch); }
      const pw = iw - cw - (side ? 2 : 0), y = meta(g, it, p, y0, pw, bottom - y0, foot ? '' : it.note); drawPrice(g, it, p, y, pw, bottom - y, { valign: side ? 'bottom' : 'middle', old: false });
    },
    treo(g, it, sym, o) {
      const p = pad(g), iw = g.w - 2 * p, ih = g.h - 2 * p, cx = g.w / 2; let y = p;
      const side = sym && isWide(g, sym, 0.38), roomy = g.h >= 44; if (side) { const lw = iw * 0.54, cw = iw - lw - 2.5, x = p; if (o.shop) { const sf = fit(o.shop, { font: 'b7', w: lw, h: ih * 0.16, max: clamp(g.h * 0.085, 1.9, 4), min: 1.7 }); y = g.block(sf, x, y) + ih * 0.05; } const f = g.cutNote(fit(it.name, { font: 'd8', w: lw, h: (p + ih - y) * (it.price ? 0.5 : 0.8), max: clamp(g.h * 0.2, 3.4, 10), min: 2, lines: 3 }), 'Tên hàng'); g.block(f, x, y); const uh = it.unit ? clamp(g.h * 0.13, 3, 7) : 0; if (it.price) { drawPrice(g, it, p + iw - cw, p, cw, ih * 0.42, { fill: BLACK, unit: false, valign: 'top', align: 'end' }); } if (uh) size(g, it.unit, x, p + ih - uh, uh, lw); drawCode(g, sym, p + iw - cw, p + ih * 0.48, cw, ih * 0.52, 'end', { dot: o.dot, maxH: 24 }); return; }
      const ch = sym ? clamp(ih * 0.3, 6.2, 18) : 0, end = p + ih - ch - (sym ? 1 : 0);
      if (o.shop && g.h >= 24) { const sf = fit(o.shop, { font: 'b7', w: iw, h: ih * 0.12, max: clamp(g.h * 0.075, 1.9, 4), min: 1.6 }); y = g.block(sf, cx, y, BLACK, 'middle') + 0.7; if (roomy) { g.rect(cx - iw * 0.09, y, iw * 0.18, clamp(g.h * 0.012, 0.25, 0.6), g.red); y += clamp(g.h * 0.012, 0.25, 0.6) + 0.9; } }
      const uh = it.unit && roomy ? clamp(g.h * 0.12, 3, 6.5) : 0, rest = end - y, f = g.cutNote(fit(it.name, { font: 'd8', w: iw, h: (rest - (uh ? uh + 0.8 : 0)) * (it.price ? 0.44 : 1), max: clamp(g.h * 0.16, 3.2, 9), min: 2, lines: 2 }), 'Tên hàng'); y = g.block(f, cx, y, BLACK, 'middle') + 0.8; if (uh) { size(g, it.unit, cx, y, uh, iw, true); y += uh + 0.9; }
      drawPrice(g, it, p, y, iw, end - y, { fill: BLACK, unit: !uh && !!it.unit, align: 'middle', inline: true, max: g.h * 0.42 }); if (sym) drawCode(g, sym, p * 0.4, p + ih - ch, g.w - p * 0.8, ch, 'middle', { dot: o.dot });
    },
    hsd(g, it, sym, o) {
      const p = pad(g), iw = g.w - 2 * p, d = dates(it.note), hh = clamp(g.h * 0.24, 4.6, 15), m = 0.7, f = g.cutNote(fit(it.name, { font: 'b7', w: iw, h: hh - 1.2, max: clamp(g.h * 0.12, 2.8, 6), min: 1.9, lines: 2 }), 'Tên hàng');
      const r = Math.max(0.8, o.r - m); g.out.push(`<path fill="#000" d="M${u(m)} ${u(m + hh)}V${u(m + r)}a${u(r)} ${u(r)} 0 0 1 ${u(r)} -${u(r)}H${u(g.w - m - r)}a${u(r)} ${u(r)} 0 0 1 ${u(r)} ${u(r)}V${u(m + hh)}z"/>`); g.block(f, p, m + (hh - f.h) / 2, WHITE);
      const y0 = m + hh + clamp(g.h * 0.04, 0.8, 2), ih = g.h - p - y0, side = sym && (sym.type === 'qr' ? g.w / g.h > 1 : clamp(iw * 0.46, 0, 40) / modules(sym) >= C.MIN_MODULE), ch = sym && !side ? clamp(ih * 0.42, 6, 16) : 0, cw = side ? (sym.type === 'qr' ? Math.min(ih, iw * 0.42) : clamp(iw * 0.46, 28.5, 40)) : 0; if (side) drawCode(g, sym, p + iw - cw, y0, cw, ih, 'end', { dot: o.dot, maxH: 20 }); if (ch) drawCode(g, sym, p * 0.4, g.h - p - ch, g.w - p * 0.8, ch, 'middle', { dot: o.dot });
      const lw = iw - cw - (side ? 2 : 0), bottom = y0 + ih - ch - (ch ? 0.8 : 0); let y = y0; const has = C.parsePrice(it.price) != null, rows = bottom - y0;
      if (d.val) { const k = clamp(rows * 0.36, 2.6, 7), row = !side && has && lw > 30, w = row ? lw * 0.55 : lw, kf = fit(`${d.key} ${d.val}`, { font: 'd9', w, h: k, max: k / 0.82, min: 2 }); g.block(kf, p, y, g.red); if (row) { drawPrice(g, it, p + w + 1.5, y, lw - w - 1.5, clamp(rows * 0.62, 2, 9), { fill: BLACK, unit: false, old: false, align: 'end', valign: 'top' }); } y += kf.h + clamp(rows * 0.07, 0.6, 1.8); if (row) { note(bottom); return; } }
      if (has) { const k = Math.min(bottom - y, clamp(rows * 0.34, 2.8, 8)); if (d.rest) { drawPrice(g, it, p, bottom - k, lw, k, { fill: BLACK, old: false, valign: 'bottom' }); note(bottom - k - 0.6); } else drawPrice(g, it, p, bottom - Math.min(bottom - y, rows * 0.62), lw, Math.min(bottom - y, rows * 0.62), { fill: BLACK, old: false, valign: 'bottom' }); } else note(bottom);
      function note(to) { const t = [d.rest, has && !side && d.val && lw > 30 && it.unit ? it.unit : ''].filter(Boolean).join('. '); if (t && to - y > 1.8) g.block(g.cutNote(fit(t, { font: 'b5', w: lw, h: to - y, max: clamp(g.h * 0.075, 1.9, 3.4), min: 1.6, lines: 9 }), 'Ghi chú'), p, y); }
    },
    toi(g, it, sym, o) {
      const p = pad(g), iw = g.w - 2 * p, ih = g.h - 2 * p, n = C.parsePrice(it.price), hh = sym ? clamp(ih * 0.3, 3, 11) : ih, qr = sym && sym.type === 'qr' && g.w / g.h >= 1.15;
      if (qr) { const s = drawCode(g, sym, 0.2, 0.2, Math.min(g.w * 0.5, g.h - 0.4), g.h - 0.4, 'start', { dot: o.dot, mid: true, maxX: 2 }), x = s.x + s.w, w = g.w - p - x, f = g.cutNote(fit(it.name, { font: 'b7', w, h: ih * (n != null ? 0.66 : 1), max: clamp(g.h * 0.12, 2.4, 5), min: 1.8, lines: 5 }), 'Tên hàng'); g.block(f, x, p + 0.6); if (it.price) drawPrice(g, it, x, p + ih * 0.7, w, ih * 0.3 - 0.6, { fill: BLACK, old: false, unit: false, valign: 'bottom' }); return; }
      const t = it.price ? (n != null ? C.money(n) + ' ₫' : it.price) : '', ps = clamp(g.h * 0.17, 2.8, 8), pw = t ? Math.min(iw * 0.45, width(t, 'd9', ps)) : 0, f = g.cutNote(fit(it.name, { font: 'b7', w: iw - pw - (pw ? 1.6 : 0), h: hh, max: clamp(g.h * 0.11, 2.4, 4.6), min: 1.8, lines: 3 }), 'Tên hàng'); g.block(f, p, p);
      if (t) { const pf = fit(t, { font: 'd9', w: pw + 0.01, h: hh, max: ps, min: 2 }); g.block(pf, p + iw, p, BLACK, 'end'); } if (sym) drawCode(g, sym, p * 0.4, p + hh + 0.8, g.w - p * 0.8, ih - hh - 0.8, 'middle', { dot: o.dot, maxH: 26 });
    },
    kho(g, it, sym, o) {
      const p = pad(g), ih = g.h - 2 * p, qr = sym && sym.type === 'qr', side = qr && g.w / g.h >= 1.15; let x = p, w = g.w - 2 * p, b = p + ih;
      if (side) { const s = drawCode(g, sym, 0.2, 0.2, Math.min(g.w * 0.47, g.h - 0.4), g.h - 0.4, 'start', { dot: o.dot, maxX: 2, mid: true }); x = s.x + s.w; w = g.w - p - x; } else if (sym) { const ch = qr ? Math.min(ih * 0.5, w) : clamp(ih * 0.34, 6.4, 18); drawCode(g, sym, p * 0.4, p + ih - ch, g.w - p * 0.8, ch, 'middle', { dot: o.dot }); b -= ch + 1; }
      const H = b - p, code = C.cleanCode(it.code), big = code || it.name, bf = fit(big, { font: 'd9', w, h: H * (code ? 0.44 : 0.9), max: clamp(g.h * 0.5, 5, 26), min: 2.4, lines: big.length > 8 ? 2 : 1 }), y = g.block(bf, x, p + (side ? 0.4 : 0)); if (!code) { g.cutNote(bf, 'Tên hàng'); return; }
      const bar = clamp(g.h * 0.02, 0.35, 1); g.rect(x, y + H * 0.05, w, bar, g.red); const sub = [it.unit, it.note].filter(Boolean).join(', '), sh = sub && H > 14 ? clamp(H * 0.16, 2.4, 5) : 0, y2 = y + H * 0.05 + bar + H * 0.05; g.block(g.cutNote(fit(it.name, { font: 'b7', w, h: b - y2 - sh - (sh ? 0.4 : 0), max: clamp(g.h * 0.12, 2.6, 6), min: 1.9, lines: 4 }), 'Tên hàng'), x, y2);
      if (sh) { const sf = fit(sub, { font: 'b5', w, h: sh, max: sh * 0.8, min: 1.6 }); g.text(sf.lines[0], x, b - sf.size * 0.12, sf.size, 'b5'); }
    },
  };
  // Ô viền ghi cỡ hoặc đơn vị trên tem quần áo.
  function size(g, t, x, y, h, w, mid) { const f = fit(t, { font: 'b7', w: w - h * 0.7, h: h, max: h * 0.6, min: 1.6 }), tw = width(f.lines[0], 'b7', f.size) + h * 0.7, x0 = mid ? x - tw / 2 : x, s = clamp(h * 0.05, 0.2, 0.35); g.rect(x0 + s / 2, y + s / 2, tw - s, h - s, 'none', h * 0.16, BLACK, s); g.text(f.lines[0], x0 + tw / 2, y + h / 2 + f.size * 0.35, f.size, 'b7', BLACK, 'middle'); g.cutNote(f, 'Đơn vị'); }

  /** Một con tem. o: {w, h, r, tpl, type, mono, shop, dpi (0 nếu không phải máy in nhiệt)}.
      Trả {svg (phần ruột), issues, code}. */
  function render(it, o) {
    const type = o.tpl === 'kho' && o.type === 'auto' ? 'qr' : o.type, c = C.resolveCode(it, type), g = pen(o.w, o.h, o.mono), dot = o.dpi ? 25.4 / o.dpi : 0;
    (T[o.tpl] || T.ke)(g, it, c.sym, { dot, shop: C.tidy(o.shop), r: o.r || 0 }); const issues = c.issues.slice(), k = g.codes[0];
    if (k && k.module < C.MIN_MODULE - 0.0005) {
      const longer = Math.ceil(k.need), fixes = k.type === 'qr' ? [] : [{ do: 'qr', label: 'In dạng QR' }]; if (k.type === 'code128' && c.code.length > 13) fixes.push({ do: 'internal', label: 'Tạo mã nội bộ' });
      issues.push({ level: 'warn', id: 'thin', module: k.module, need: longer, fixes, msg: `Vạch mảnh nhất chỉ ${C.mm(k.module)} mm, máy quét khó đọc (nên từ ${C.mm(C.MIN_MODULE)} mm). ${k.type === 'qr' ? 'Chọn tem to hơn hoặc rút ngắn mã.' : `Chọn tem rộng từ ${longer} mm, rút ngắn mã, hoặc in dạng QR.`}` });
    }
    const seen = new Set(); for (const w of g.warn) if (!seen.has(w.msg)) { seen.add(w.msg); issues.push(Object.assign({ fixes: [] }, w)); }
    if (it.price && C.parsePrice(it.price) == null) issues.push({ level: 'info', id: 'price', msg: 'Giá này không phải con số, nên tem in nguyên chữ bạn gõ.', fixes: [] });
    if (it.old && C.parsePrice(it.price) != null && !(C.parsePrice(it.old) > C.parsePrice(it.price))) issues.push({ level: 'info', id: 'old', msg: 'Giá gốc không cao hơn giá bán nên không in giá gạch.', fixes: [] });
    return { svg: g.out.join(''), issues, code: k || null, sym: c.sym };
  }
  const wrapSvg = (inner, w, h, attrs) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${u(w)} ${u(h)}"${attrs || ''}>${inner}</svg>`;

  // ---------- Trang in ----------
  /** SVG một tờ đúng khổ, đã áp mức căn máy in. page: danh sách {i, k, slot}. draw(i) trả ruột SVG của mặt hàng i. */
  function sheetSvg(paper, page, draw, cal, cut) {
    const c = cal || C.NOCAL; let s = '';
    for (const x of page) { const q = C.slot(paper, x.slot); s += `<svg x="${u(q.x)}" y="${u(q.y)}" width="${u(q.w)}" height="${u(q.h)}" viewBox="0 0 ${u(q.w)} ${u(q.h)}">${draw(x.i)}${cut ? `<rect x="0" y="0" width="${u(q.w)}" height="${u(q.h)}" rx="${u(paper.r)}" fill="none" stroke="#888" stroke-width="20"/>` : ''}</svg>`; }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.pw}mm" height="${paper.ph}mm" viewBox="0 0 ${u(paper.pw)} ${u(paper.ph)}"><g transform="matrix(${c.sx} 0 0 ${c.sy} ${u(c.ox)} ${u(c.oy)})">${s}</g></svg>`;
  }
  /** Trang in thử: dấu cộng, thước ngang dọc có vạch mm, đường viền từng ô tem. */
  function testSvg(paper, cal) {
    const c = cal || C.NOCAL, t = C.testSpec(paper), big = paper.pw >= 100 && paper.ph >= 100, o = [], line = (x1, y1, x2, y2, w, col) => o.push(`<path d="M${u(x1)} ${u(y1)}L${u(x2)} ${u(y2)}" stroke="${col || '#000'}" stroke-width="${u(w)}" fill="none"/>`), txt = (s, x, y, z, a) => o.push(`<text x="${u(x)}" y="${u(y)}" font-size="${u(z)}" style="font-family:'Be Vietnam Pro';font-weight:500" fill="#000"${a ? ` text-anchor="${a}"` : ''}>${esc(s)}</text>`);
    for (let i = 0; i < C.perSheet(paper); i++) { const q = C.slot(paper, i); o.push(`<rect x="${u(q.x)}" y="${u(q.y)}" width="${u(q.w)}" height="${u(q.h)}" rx="${u(paper.r)}" fill="none" stroke="#9a9a9a" stroke-width="15" stroke-dasharray="100 80"/>`); }
    const a = big ? 6 : 2.5, z = big ? 3 : 1.7; line(t.cx - a, t.cy, t.cx + a, t.cy, 0.2); line(t.cx, t.cy - a, t.cx, t.cy + a, 0.2);
    for (let i = 0; i <= t.rx; i++) { const L = i % 10 === 0 ? a * 0.8 : i % 5 === 0 ? a * 0.55 : a * 0.32; line(t.cx + i, t.cy, t.cx + i, t.cy + L, i % 10 ? 0.12 : 0.2); if (big && i && i % 10 === 0) txt(i, t.cx + i, t.cy + a * 0.8 + z, z, 'middle'); }
    for (let i = 0; i <= t.ry; i++) { const L = i % 10 === 0 ? a * 0.8 : i % 5 === 0 ? a * 0.55 : a * 0.32; line(t.cx, t.cy + i, t.cx + L, t.cy + i, i % 10 ? 0.12 : 0.2); if (big && i && i % 10 === 0) txt(i, t.cx + a * 0.8 + 0.8, t.cy + i + z * 0.35, z); }
    line(t.cx, t.cy, t.cx + t.rx, t.cy, 0.2); line(t.cx, t.cy, t.cx, t.cy + t.ry, 0.2);
    if (big) ['Trang in thử của Tem Nhãn', `1. Đo thước ngang: từ 0 đến ${t.rx} dài bao nhiêu mm?`, `2. Đo thước dọc: từ 0 đến ${t.ry} dài bao nhiêu mm?`, `3. Dấu cộng ở góc trên cách mép trái, mép trên bao nhiêu mm? Đúng là ${t.cx} và ${t.cy}.`, '4. Gõ bốn số đo vào mục Căn máy in.', 'Chồng trang này lên tờ tem rồi soi trước đèn: viền đứt phải trùng với viền tem.'].forEach((s, i) => txt(s, t.cx + 16, t.cy + 22 + i * 7, i ? 3.6 : 5.4));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.pw}mm" height="${paper.ph}mm" viewBox="0 0 ${u(paper.pw)} ${u(paper.ph)}"><g transform="matrix(${c.sx} 0 0 ${c.sy} ${u(c.ox)} ${u(c.oy)})">${o.join('')}</g></svg>`;
  }
  const pageCss = (paper) => `@page{size:${paper.pw}mm ${paper.ph}mm;margin:0}@media print{.psheet{width:${paper.pw}mm;height:${C.r2(paper.ph - 0.2)}mm}}`;
  return { render, wrapSvg, sheetSvg, testSvg, pageCss, fit, width, RED, YELLOW };
});
