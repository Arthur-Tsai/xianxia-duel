// 2D 立繪引擎：在瀏覽器 canvas 上以曲線、髮絲、皺褶與金屬描邊作畫
const W = 900, H = 1200, K = 2;
let g, seed = 1;
const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + (b - a) * R(), pick = a => a[R() * a.length | 0];
const mk = () => { const c = document.createElement('canvas'); c.width = W * K; c.height = H * K; const x = c.getContext('2d'); x.scale(K, K); x.lineCap = x.lineJoin = 'round'; return [c, x]; };
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const al = (c, a) => `rgba(${rgb(c).join()},${a})`;
const save = f => { g.save(); f(); g.restore(); };
const mir = f => { for (const s of [-1, 1]) save(() => { g.scale(s, 1); f(s); }); };
// Catmull-Rom 取樣
const samp = (p, n = 40) => { const o = [], L = p.length - 1; for (let i = 0; i <= n; i++) { const u = i / n * L, k = Math.min(L - 1, u | 0), t = u - k, a = p[Math.max(0, k - 1)], b = p[k], c = p[k + 1], d = p[Math.min(L, k + 2)]; o.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } return o; };
const poly = (p, close) => { const q = new Path2D(); p.forEach((v, i) => i ? q.lineTo(v[0], v[1]) : q.moveTo(v[0], v[1])); if (close) q.closePath(); return q; };
const curve = (p, n) => poly(samp(p, n || p.length * 10));
// 封閉形：以多段曲線首尾相接，保留尖角
const shape = (...segs) => poly(segs.flatMap(s => s.length > 2 ? samp(s, s.length * 9) : s), 1);
const lin = (x0, y0, x1, y1, ...st) => { const q = g.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => Array.isArray(c) ? q.addColorStop(c[0], c[1]) : q.addColorStop(i / (st.length - 1), c)); return q; };
const rad = (x, y, r, ...st) => { const q = g.createRadialGradient(x, y, 0, x, y, r); st.forEach((c, i) => Array.isArray(c) ? q.addColorStop(c[0], c[1]) : q.addColorStop(i / (st.length - 1), c)); return q; };
const fill = (p, c) => { g.fillStyle = c; g.fill(p); }, line = (p, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.stroke(p); };
const blur = (b, f, op) => save(() => { g.filter = `blur(${b * K}px)`; if (op) g.globalCompositeOperation = op; f(); });
const clip = (p, f) => save(() => { g.clip(p); f(); });
const norm = s => s.map((p, i) => { const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l, dx / l]; });
const ribbon = (p, w, n = 36) => { const s = samp(p, n), m = norm(s), L = [], Q = []; s.forEach((v, i) => { const k = w(i / n); L.push([v[0] + m[i][0] * k, v[1] + m[i][1] * k]); Q.unshift([v[0] - m[i][0] * k, v[1] - m[i][1] * k]); }); return poly([...L, ...Q], 1); };
// 筆鋒漸細的線
const taper = (p, w, c, a = .12) => fill(ribbon(p, t => w / 2 * Math.min(1, t / a + .15) * Math.pow(1 - t, .6)), c);

// ---------- 頭髮 ----------
const HAIR = { black: { d: '#0b0c14', m: '#1e2130', l: '#434a66', h: '#93a4d0' }, brown: { d: '#150e10', m: '#30232a', l: '#5d4850', h: '#b59ba6' }, white: { d: '#76839f', m: '#c3cde0', l: '#eef3fc', h: '#ffffff' }, lav: { d: '#5d5688', m: '#a9a2d2', l: '#dcd8f6', h: '#ffffff' }, green: { d: '#0c1518', m: '#1f3234', l: '#486a68', h: '#a2d0c6' } };
function lock(p, w, c, o = {}) {
  const n = o.n || Math.max(5, w * 1.7 | 0), s = samp(p, 46), m = norm(s), A = s[0], B = s.at(-1), prof = t => w * Math.pow(Math.sin(Math.PI * (o.root ?? .2) + Math.PI * (1 - (o.root ?? .2)) * t), .85), hl = o.hl ?? .3;
  const path = ribbon(p, prof, 46); blur(4, () => { g.translate(2, 4); fill(path, 'rgba(6,8,18,.38)'); });
  fill(path, lin(A[0], A[1], B[0], B[1], [0, c.d], [Math.max(.02, hl - .12), c.m], [hl, mix(c.m, c.l, .45)], [Math.min(.97, hl + .2), c.m], [1, mix(c.d, c.m, .5)]));
  clip(path, () => { for (let i = 0; i < n; i++) { const q = rr(-1, 1), wob = rr(-.12, .12), t0 = rr(0, .15) * 46 | 0, t1 = 46 - (rr(0, .25) * 46 | 0), dark = R() < .45; g.globalAlpha = rr(.3, .85); line(poly(s.slice(t0, t1).map((v, j) => { const e = (j + t0) / 46, k = prof(e) * (q + wob * Math.sin(e * 5 + i)); return [v[0] + m[j + t0][0] * k, v[1] + m[j + t0][1] * k]; })), dark ? c.d : R() < .6 ? c.l : c.m, rr(.5, 1.5)); }
    for (let i = 0; i < n * .8; i++) { const q = rr(-.95, .95), a = Math.max(0, (hl + rr(-.13, .02)) * 46 | 0), b = Math.min(45, a + rr(4, 11) | 0); if (b - a < 3) continue; g.globalAlpha = rr(.12, .5) * (1 - q * q * .5); line(poly(s.slice(a, b).map((v, j) => { const k = prof((j + a) / 46) * q; return [v[0] + m[j + a][0] * k, v[1] + m[j + a][1] * k]; })), c.h, rr(.5, 1.3)); } });
}
const wisp = (p, c, w = 1.6) => { taper(p, w, c.m); taper(p.map(([x, y]) => [x + .6, y]), w * .5, c.l); };

// ---------- 金屬、寶石 ----------
const METAL = { silver: ['#2c3446', '#8b97ad', '#dfe7f4', '#ffffff'], gold: ['#42290f', '#a9762c', '#ecc772', '#fff6cf'], bronze: ['#2b1a12', '#7d5636', '#c79a68', '#f7ddb2'], dark: ['#07080e', '#2c2f40', '#6d7389', '#c9d0e4'], ice: ['#3c5f86', '#93c0e6', '#dff3ff', '#ffffff'], jade: ['#1c3a33', '#5d9b83', '#b9e6cf', '#f4fff8'] };
function metal(p, w, m = 'silver', fl = 0) { const c = METAL[m], s = samp(p, p.length * 9), n = s.length - 1, wf = t => w / 2 * (fl ? Math.pow(1 - t, .55) * Math.min(1, .5 + t * 3) : 1); const rb = (o, k) => ribbon(s.map(v => [v[0] + o * w, v[1] + o * w]), t => wf(t) * k + .01, n); save(() => { g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 3 * K; g.shadowOffsetY = 1.5 * K; fill(ribbon(s, t => wf(t) + Math.min(1.2, w * .3), n), c[0]); }); fill(rb(0, 1), c[1]); fill(rb(-.09, .62), c[2]); fill(rb(-.15, .25), c[3]); }
const spiral = (x, y, r, a0, turn, dir = 1) => Array.from({ length: 16 }, (_, i) => { const t = i / 15, a = a0 + dir * t * turn, q = r * (1 - t * .86); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
const curl = (x, y, r, a, w, m, dir = 1, turn = 7) => metal([[x, y], ...spiral(x + Math.cos(a) * r, y + Math.sin(a) * r, r, a + Math.PI, turn, dir).slice(1)], w, m, 1);
// 卷草紋：主莖兩側交錯捲曲
function vine(p, w, m, r = 12, every = 7) { const s = samp(p, 60), n = norm(s); metal(p, w, m, 1); let d = 1; for (let i = every; i < 56; i += every) { const k = r * (1 - i / 80); curl(s[i][0], s[i][1], k, Math.atan2(n[i][1] * d, n[i][0] * d), w * .8, m, d, 6.3); d = -d; } }
function gem(x, y, w, h, c, m = 'silver') { const p = shape([[x, y - h], [x + w * .75, y - h * .25], [x + w * .8, y + h * .35], [x, y + h]], [[x, y + h], [x - w * .8, y + h * .35], [x - w * .75, y - h * .25], [x, y - h]]); blur(6, () => { g.globalAlpha = .7; fill(p, c); }, 'screen'); if (m) line(p, METAL[m][0], 4.4), line(p, METAL[m][2], 2.6); fill(p, lin(x - w, y - h, x + w, y + h, mix(c, '#ffffff', .75), c, mix(c, '#000018', .6), mix(c, '#ffffff', .3))); g.fillStyle = 'rgba(255,255,255,.92)'; g.beginPath(); g.ellipse(x - w * .28, y - h * .2, w * .16, h * .2, .4, 0, 7); g.fill(); }
const bead = (x, y, r, a = '#ffffff', b = '#7d8aa6') => { g.fillStyle = rad(x - r * .3, y - r * .35, r * 1.5, a, mix(a, b, .5), b); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const chain = (p, r = 1.7, a, b) => { const s = samp(p, 200); let L = s[0]; for (const v of s) if (Math.hypot(v[0] - L[0], v[1] - L[1]) > r * 2.3) { bead(v[0], v[1], r, a, b); L = v; } };

// ---------- 衣料 ----------
// folds: [[點..., 寬, 明暗]]
function cloth(path, c, o = {}) { const { d = mix(c, '#101630', .55), l = mix(c, '#ffffff', .5) } = o, b = o.box || [150, 600, 750, 1200];
  save(() => { g.shadowColor = 'rgba(4,8,24,.5)'; g.shadowBlur = 14 * K; g.shadowOffsetY = 5 * K; fill(path, lin(b[0], b[1], b[2], b[3], [0, l], [.3, c], [.7, mix(c, d, .35)], [1, d])); });
  clip(path, () => { for (const f of o.folds || []) { const [p, w, k] = f; blur(w * .32, () => { g.globalAlpha = Math.abs(k); fill(ribbon(p, t => w / 2 * Math.sin(Math.PI * Math.min(1, .12 + t * .9))), k < 0 ? d : l); }); if (k < 0) { g.globalAlpha = Math.min(.3, -k * .4); taper(p.map(([x, y]) => [x + w * .18, y]), 2.2, mix(d, '#04050f', .3)); g.globalAlpha = 1; } }
    if (o.pat) { g.globalAlpha = o.pa || .35; o.pat(); g.globalAlpha = 1; } g.globalAlpha = .05; g.strokeStyle = '#ffffff'; g.lineWidth = .5; for (let y = b[1] - 100; y < b[3] + 60; y += 3.2) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 40); g.stroke(); } });
  if (o.edge) line(path, o.edge, 1.2); }
const hem = (p, m, w = 3.2, gap = 9) => { metal(p, w, m); const s = samp(p, 40), n = norm(s); metal(s.filter((_, i) => i % 4 === 0).map((v, i) => [v[0] + n[i * 4][0] * gap, v[1] + n[i * 4][1] * gap]), w * .55, m); };

// ---------- 臉 ----------  局部座標：眼線 y=0，下巴 y≈148
let turn = 0; const YS = y => y > 0 ? y * .86 : y, M = (x, y) => [x + turn * (1 - (x / 110) ** 2) * (y > 120 ? .55 : 1), YS(y)], MM = p => p.map(([x, y]) => M(x, y));
const faceShape = f => { const j = f.jaw, half = s => [[0, -128], [58 * s, -112], [88 * s, -62], [90 * s, -8], [(86 + j * .2) * s, 38], [(75 + j) * s, 82], [(50 + j) * s, 120], [(23 + j * .5) * s, 143 + f.chin], [0, 149 + f.chin]]; const a = half(1), b = half(-1).reverse(); return poly(samp(a, 70).concat(samp(b, 70)).map(([x, y]) => [x + (y > 60 ? turn * .6 * (y - 60) / 90 : 0), YS(y)]), 1); };
function eye(s, f) {
  const e = f.eye, w = e.w, cx = 42 * s, cy = 2, X = (x, y) => { const q = M(cx + s * x, cy + y); return q; };
  const up = [[-w * .54, 5], [-w * .3, -e.h * .42], [0, -e.h * .66], [w * .32, -e.h * .52], [w * .56, -e.tilt]].map(p => X(...p)), lo = [[w * .56, -e.tilt], [w * .3, e.h * .3], [0, e.h * .46], [-w * .3, e.h * .36], [-w * .52, 6]].map(p => X(...p)), P = shape(up, lo);
  blur(7, () => { g.globalAlpha = f.shadow ?? .5; fill(shape([[-w * .6, 4], [-w * .2, -e.h * 1.25], [w * .4, -e.h * 1.2], [w * .85, -e.tilt - 6]].map(p => X(...p)), [[w * .85, -e.tilt - 6], [w * .4, e.h * .5], [-w * .3, e.h * .6], [-w * .6, 4]].map(p => X(...p))), f.lid); });
  fill(P, lin(...X(0, -e.h * .7), ...X(0, e.h * .5), '#8f8996', '#efeaee', '#fbf7f6'));
  clip(P, () => { const [ix, iy] = X(e.look * s, -e.h * .13), r = e.r; g.fillStyle = rad(ix, iy + r * .3, r * 1.08, [0, mix(e.c, '#ffffff', .55)], [.45, e.c], [.78, mix(e.c, '#080a1c', .5)], [1, '#0a0a16']); g.beginPath(); g.ellipse(ix, iy, r * .94, r, 0, 0, 7); g.fill();
    for (let i = 0; i < 40; i++) { const a = R() * 6.283; g.globalAlpha = rr(.1, .4); line(poly([[ix + Math.cos(a) * r * .36, iy + Math.sin(a) * r * .36], [ix + Math.cos(a) * r * .84, iy + Math.sin(a) * r * .84]]), Math.sin(a) > 0 ? mix(e.c, '#ffffff', .7) : '#0a0c1c', .5); } g.globalAlpha = 1;
    g.fillStyle = '#06060e'; g.beginPath(); g.arc(ix, iy, r * .4, 0, 7); g.fill();
    blur(2.6, () => { g.globalAlpha = .65; taper(up.map(([x, y]) => [x, y + 3]), 11, '#15101c', .01); });
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ix - r * .34, iy - r * .4, r * .25, r * .3, -.3, 0, 7); g.fill(); g.globalAlpha = .7; g.beginPath(); g.arc(ix + r * .36, iy + r * .42, r * .13, 0, 7); g.fill(); });
  g.globalAlpha = .55; line(curve(lo), '#5c2f35', 1); g.globalAlpha = 1; { const [ax, ay] = X(-w * .47, 5); g.fillStyle = 'rgba(214,130,130,.7)'; g.beginPath(); g.ellipse(ax, ay, 2.6, 1.8, 0, 0, 7); g.fill(); }
  // 上睫毛與眼尾
  const wing = [...up.slice(0, 4), X(w * .56, -e.tilt - 1), X(w * .72, -e.tilt - 6 - e.wing)]; fill(ribbon(wing, t => (.8 + e.lash * Math.sin(Math.PI * Math.min(1, t * .78 + .06))) * (t > .86 ? (1 - t) / .14 : 1)), '#140d16');
  for (let i = 0; i < e.n; i++) { const t = .3 + i / e.n * .7, q = samp(up, 40)[Math.min(40, t * 40 | 0)]; taper([q, [q[0] + s * (1 + t * 3), q[1] - 2 - t], [q[0] + s * (3 + t * 6), q[1] - 3 - t * 3]], 1.3, '#140d16', .01); }
  g.globalAlpha = .5; taper([[-w * .42, -e.h * .55], [-w * .05, -e.h * 1.02], [w * .3, -e.h * .85], [w * .6, -e.tilt - 6]].map(p => X(...p)), 1.7, '#5a2c36', .3); g.globalAlpha = 1;
  if (e.under) { g.globalAlpha = .55; taper([[-w * .1, e.h * .56], [w * .25, e.h * .44], [w * .62, -e.tilt + 1]].map(p => X(...p)), 2, e.under, .4); g.globalAlpha = 1; }
  // 眉
  const b = f.brow, bp = [[-w * .56, -b.y + b.in], [-w * .1, -b.y - b.arch * .7], [w * .36, -b.y - b.arch], [w * .86, -b.y + b.out]].map(p => X(...p)); g.globalAlpha = .75; fill(ribbon(bp, t => b.w / 2 * Math.min(1, .55 + t * 2) * Math.pow(1 - t, .5)), b.c); g.globalAlpha = .7; const bs = samp(bp, 40); for (let i = 0; i < 34; i++) { const q = bs[i], k = b.w * (1 - i / 44); taper([[q[0], q[1] + rr(0, k * .55)], [q[0] + s * 5, q[1] - rr(0, k * .3)], [q[0] + s * 10, q[1] - rr(-1, k * .35)]], .9, mix(b.c, '#000000', .3), .01); } g.globalAlpha = 1;
}
function face(f) {
  const P = faceShape(f), sk = f.skin, sd = mix(sk, f.warm || '#a4505c', .42), dk = mix(sk, '#4a2338', .6);
  mir(s => { const q = shape([[84, -14], [98, -22], [103, 2], [96, 32], [84, 40]]); fill(q, lin(84, 0, 104, 0, sd, sk)); line(curve([[90, -8], [97, -6], [96, 14], [90, 26]]), al(dk, .5), 1.4); });
  save(() => { g.shadowColor = 'rgba(20,8,30,.55)'; g.shadowBlur = 10 * K; g.shadowOffsetY = 7 * K; fill(P, sk); });
  clip(P, () => {
    g.fillStyle = rad(-18 + turn, -14, 190, [0, mix(sk, '#ffffff', .5)], [.45, sk], [.85, mix(sk, sd, .75)], [1, sd]); g.fillRect(-140, -180, 280, 360);
    blur(15, () => { g.globalAlpha = .6; fill(shape([[60, -60], [84, 10], [58, 70], [66, 96], [20, 160], [120, 170], [130, -60]]), sd); g.globalAlpha = .32; fill(shape([[-74, 30], [-52, 66], [-66, 100], [-20, 162], [-120, 160], [-120, 30]]), sd); });
    blur(12, () => { g.globalAlpha = f.blush; g.fillStyle = f.blushC || '#e8707c'; for (const s of [-1, 1]) { const [x, y] = M(54 * s, 45); g.beginPath(); g.ellipse(x, y, 24, 13, -.25 * s, 0, 7); g.fill(); } });
    blur(13, () => { g.globalAlpha = .5; g.fillStyle = al(mix(sd, '#50305c', .3), 1); g.fillRect(-120, -170, 240, 88); });
    // 鼻
    const N = (x, y) => M(x, y); blur(5, () => { g.globalAlpha = .6; fill(shape([N(9, -20), N(8, 20), N(13, 56), N(15, 64), N(24, 60), N(17, 20), N(22, -14)]), sd); g.globalAlpha = .3; fill(shape([N(-20, -18), N(-10, -6), N(-9, 14), N(-17, -4)]), sd); g.globalAlpha = .55; fill(shape([N(-13, 66), N(0, 71), N(14, 66), N(8, 78), N(-8, 78)]), sd); });
    blur(2.4, () => { g.globalAlpha = .75; line(poly([N(-1, -16), N(-1.5, 20), N(-2, 48)]), mix(sk, '#ffffff', .82), 4); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(...N(-2, 56), 5, 4.5, 0, 0, 7); g.fill(); });
    g.globalAlpha = .75; for (const s of [-1, 1]) { taper([N(5 * s, 66), N(9 * s, 63.5), N(13 * s, 65)], 2.6, dk, .3); g.globalAlpha = .4; taper([N(14.5 * s, 65), N(17 * s, 59), N(14.5 * s, 53)], 1.8, dk, .3); g.globalAlpha = .75; } g.globalAlpha = 1;
    if (f.chin > 0 || f.male) blur(8, () => { g.globalAlpha = .13; mir(() => fill(shape([[52, 48], [72, 40], [60, 88], [40, 104]]), dk)); });
  });
  // 唇
  const l = f.lip, y = 94, lw = l.w, N = (x, v) => M(x, y + v), up = shape([N(-lw, 0), N(-lw * .5, -5.5), N(-4, -8.5), N(0, -6.4), N(4, -8.5), N(lw * .5, -5.5), N(lw, 0)], [N(lw, 0), N(lw * .4, 1.2), N(0, 2.4), N(-lw * .4, 1.2), N(-lw, 0)]), lo = shape([N(-lw * .92, .5), N(0, 2.2), N(lw * .92, .5)], [N(lw * .92, .5), N(lw * .5, 9), N(0, 12 * l.f), N(-lw * .5, 9), N(-lw * .92, .5)]);
  blur(1, () => { fill(up, mix(l.c, '#3a0a18', .25)); fill(lo, lin(...N(0, 0), ...N(0, 12), mix(l.c, '#5a1020', .15), l.c, mix(l.c, '#ffffff', .22))); }); g.globalAlpha = .85; fill(ribbon([N(-lw, .4), N(-lw * .4, 1.4), N(0, 2.4), N(lw * .4, 1.4), N(lw, .4)], t => .3 + Math.sin(t * Math.PI) * .9), '#4c1220'); blur(1.4, () => { g.globalAlpha = .65; line(curve([N(-7, 7), N(0, 8), N(6, 7)]), '#ffffff', 2.2); }); blur(4, () => { g.globalAlpha = .4; line(curve([N(-12, 18), N(0, 20), N(12, 18)]), sd, 4); }); g.globalAlpha = 1;
  for (const s of [-1, 1]) eye(s, f);
  if (f.mark) f.mark();
}
function neck(f, w = 40) { const sk = f.skin, sd = mix(sk, '#8c3f55', .5), p = shape([[-w, 90], [-w + 3, 165], [-w - 16, 215], [-120, 260]], [[-120, 260], [0, 330], [120, 260]], [[120, 260], [w + 16, 215], [w - 3, 165], [w, 90]]); fill(p, lin(-60, 0, 80, 0, mix(sk, '#ffffff', .15), sk, sd)); clip(p, () => { blur(12, () => { g.globalAlpha = .85; fill(shape([[-70, 80], [-46, 130], [0, 178], [52, 138], [80, 80]]), mix(sd, '#40203c', .4)); }); blur(3, () => { g.globalAlpha = .35; taper([[-26, 170], [-12, 215], [-5, 246]], 5, sd); taper([[30, 160], [16, 215], [7, 246]], 6, sd); }); }); }
// 髮際與頭頂。mode: part 中分、up 束起
function cap(c, mode = 'part', px = 0) {
  const out = [[-94, 34], [-104, -30], [-98, -92], [-64, -150], [0, -174], [64, -150], [98, -92], [104, -30], [94, 34]], inn = mode === 'part' ? [[90, 36], [83, -2], [61, -50], [px + 13, -90], [px, -101], [px - 13, -90], [-61, -50], [-83, -2], [-90, 36]] : [[92, 34], [89, -26], [79, -60], [50, -88], [0, -97], [-50, -88], [-79, -60], [-89, -26], [-92, 34]];
  blur(7, () => { g.translate(0, 8); g.globalAlpha = .5; fill(shape(out, inn), '#2a1430'); }); fill(shape(out, inn), lin(0, -175, 0, 40, mix(c.m, c.d, .3), c.m, c.d));
  const st = [], N = 430; for (let i = 0; i < N; i++) { const s = i % 2 ? 1 : -1, k = R(); st.push(mode === 'part' ? [[px * (1 - k), -98 - 74 * k], [s * (38 + 28 * k) + px * .4, -82 - 66 * k], [s * (71 + 26 * k), -40 - 48 * k], [s * (88 + 13 * k), 0 - 6 * k], [s * (90 + 8 * k), 36]] : (() => { const a = Math.PI * (.02 + .96 * R()), x = Math.cos(a) * 91, y = -26 - Math.sin(a) * 71; return [[x, y + (Math.abs(x) > 80 ? 40 * R() : 0)], [x * (.92 + .16 * k), y - 34 - 12 * k], [x * .45, -152 - 8 * k], [x * .08, -170]]; })()); }
  clip(shape(out, inn), () => { st.forEach((p, i) => { const s = samp(p, 22); g.globalAlpha = rr(.35, .85); line(poly(s), i % 5 < 2 ? c.d : i % 5 < 4 ? c.l : c.m, rr(.5, 1.5)); if (i % 2) { const a = mode === 'part' ? rr(6, 9) | 0 : rr(4, 8) | 0; g.globalAlpha = rr(.2, .6); line(poly(s.slice(a, a + 5)), c.h, rr(.6, 1.4)); } }); });
}
// ---------- 收尾：受光、邊光、柔光 ----------
function finish(src, o) { const [c, x] = mk(); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(src, 0, 0);
  const [e, y] = mk(); y.setTransform(1, 0, 0, 1, 0, 0); y.drawImage(src, 0, 0); y.globalCompositeOperation = 'destination-out'; y.filter = `blur(${2 * K}px)`; y.drawImage(src, 4 * K, 5 * K); y.filter = 'none'; y.globalCompositeOperation = 'source-in'; y.fillStyle = o.rim; y.fillRect(0, 0, W * K, H * K);
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .75; x.drawImage(e, 0, 0); x.globalAlpha = 1;
  const G = (a, b, ...s) => { const q = x.createLinearGradient(...a, ...b); s.forEach((v, i) => q.addColorStop(i / (s.length - 1), v)); return q; };
  x.globalCompositeOperation = 'source-atop'; x.fillStyle = G([0, 0], [W * K, H * K], 'rgba(255,255,255,.10)', 'rgba(255,255,255,0)', 'rgba(10,18,60,.30)'); x.fillRect(0, 0, W * K, H * K);
  x.globalCompositeOperation = 'soft-light'; x.globalAlpha = .35; x.filter = `blur(${14 * K}px)`; x.drawImage(src, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'destination-in'; x.globalAlpha = 1; x.drawImage(src, 0, 0);
  x.fillStyle = G([0, 1000 * K], [0, H * K], '#000', 'rgba(0,0,0,0)'); x.fillRect(0, 0, W * K, H * K); return c; }
