/* peel.js: hình học và chuyển động của con tem được bóc. Phần hình học thuần, chạy được trong Node. MIT.
   Nếp gấp là một đường thẳng chạy từ góc dưới phải lên góc trên trái. Phần tem đã qua nếp được lật đối xứng qua đường đó. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.TemPeel = make(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const N = [-0.8, -0.6];
  /** Ở độ gấp s: face là phần mặt tem còn nằm, flap là mặt sau đã lật lên. Mỗi đa giác luôn 6 điểm để clip-path nối mượt. */
  function fold(w, h, s, n) {
    const [nx, ny] = n || N, d = (p) => (p[0] - w) * nx + (p[1] - h) * ny - s, rect = [[0, 0], [w, 0], [w, h], [0, h]];
    const cut = (sign) => { const o = []; rect.forEach((a, i) => { const b = rect[(i + 1) % 4], da = d(a) * sign, db = d(b) * sign; if (da >= 0) o.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const k = da / (da - db); o.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }); return o; };
    const six = (p) => { const o = p.length ? p.slice(0, 6) : [[w, h]]; while (o.length < 6) o.push(o[o.length - 1]); return o; };
    return { face: six(cut(1)), flap: six(cut(-1).map((p) => { const k = d(p); return [p[0] - 2 * k * nx, p[1] - 2 * k * ny]; })) };
  }
  const reach = (w, h, n) => -(w * (n || N)[0] + h * (n || N)[1]);
  const poly = (pts, dx, dy) => `polygon(${pts.map((p) => `${(p[0] + dx).toFixed(1)}px ${(p[1] + dy).toFixed(1)}px`).join(',')})`;
  const STEPS = 18, out = (t) => 1 - Math.pow(1 - t, 2.2);
  /** Bóc con tem khỏi ô. box: lớp chứa; q: {x, y, w, h} tính bằng px; html: ruột SVG của tem (có thể trống). */
  function lift(M, box, q, html, r, delay) {
    if (M.reduced) return Promise.resolve();
    const { w, h } = q, S = reach(w, h) * 0.6, D = Math.hypot(w, h), el = (c, p) => { const e = document.createElement('div'); e.className = c; p.appendChild(e); return e; };
    const g = el('ghost', box); g.style.cssText = `left:${q.x}px;top:${q.y}px;width:${w}px;height:${h}px`;
    const face = el('gface', g); face.style.borderRadius = r + 'px'; face.innerHTML = html; const cast = el('gcast', g), flap = el('gflap', cast), shade = el('gshade', flap);
    flap.style.cssText = `left:${-w}px;top:${-h}px;width:${3 * w}px;height:${3 * h}px`; shade.style.cssText = `width:${2 * D}px;height:${D}px`; const turn = Math.atan2(-N[0], N[1]);
    const F = [], B = [], G = []; for (let i = 0; i <= STEPS; i++) { const s = S * out(i / STEPS), p = fold(w, h, s); F.push({ clipPath: poly(p.face, 0, 0) }); B.push({ clipPath: poly(p.flap, w, h) }); G.push({ transform: `translate(${(2 * w - D + s * N[0]).toFixed(1)}px,${(2 * h + s * N[1]).toFixed(1)}px) rotate(${turn}rad)` }); }
    const o = { duration: 430, easing: 'linear', fill: 'both', delay: delay || 0 }; M.run(face, F, o); M.run(flap, B, o); M.run(shade, G, o);
    const a = M.run(g, [{ transform: 'none', opacity: 1, easing: 'cubic-bezier(.5,0,.6,1)' }, { transform: `translate(${-w * 0.03}px,${-h * 0.05}px) rotate(-1deg)`, opacity: 1, offset: 0.45, easing: 'cubic-bezier(.3,0,.7,.6)' }, { transform: `translate(${-w * 0.18}px,${-h * 0.9 - 26}px) rotate(-9deg) scale(1.08)`, opacity: 0 }], { duration: 640, easing: 'linear', delay: delay || 0, fill: 'both' });
    const end = () => g.remove(); setTimeout(end, 900 + (delay || 0)); return a.finished.then(end, end);
  }
  return { fold, reach, lift, N };
});
