// 寫實臉部：以解析高度場描述骨相，逐像素計算法線、投影、遮蔽、皮膚透光與油光
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2)), G2 = (x, y, cx, cy, sx, sy) => G(Math.abs(x), y, cx, cy, sx, sy);
const interp = (t, v) => { for (let i = 1; i < t.length; i++) if (v <= t[i][0]) { const [a, p] = t[i - 1], [b, q] = t[i], k = clamp((v - a) / (b - a)), m0 = i > 1 ? (q - t[i - 2][1]) / (b - t[i - 2][0]) : (q - p) / (b - a), m1 = i < t.length - 1 ? (t[i + 1][1] - p) / (t[i + 1][0] - a) : (q - p) / (b - a), h = b - a, k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * p + (k3 - 2 * k2 + k) * h * m0 + (3 * k2 - 2 * k3) * q + (k3 - k2) * h * m1; } return t.at(-1)[1]; };
const EX = 37, EY = 1, MY = 82; // 眼心、嘴線
let F = null, turn = 0;
const widthTab = f => { const j = f.jaw, m = f.male ? 1 : 0; return [[-140, 60], [-112, 80], [-66, 88], [-20, 89], [18, 87], [48, 80 + m * 2 + j * .3], [74, 68 + m * 5 + j * .7], [94, 53 + m * 5 + j * .8], [109, 37 + m * 5 + j * .6], [120, 22 + m * 4 + j * .4], [127, 9 + m * 2], [129.5, 0]]; };
function field(f) {
  const W0 = widthTab(f), m = f.male ? 1 : 0, lw = f.lip.w, lf = f.lip.f, ns = f.nose || (m ? 1 : .74), sml = f.smile ?? (m ? .8 : 2.2), my = x => MY - sml * Math.min(1.3, (x / lw) ** 2);
  const w = y => Math.max(.01, interp(W0, y));
  const z = (x, y) => {
    const a = Math.abs(x), r = Math.min(1, a / w(y)), Y = my(x); let v = 78 * Math.pow(Math.max(0, 1 - Math.pow(r, 2.5)), .56); v *= y > 34 ? Math.pow(Math.max(0, 1 - Math.pow((y - 34) / 97, 3.2)), .42) : 1; if (y < -34) v -= 24 * ((-34 - y) / 90) ** 2;
    v += (2.4 + m * 4) * G2(x, y, 34, -21, 27, 7) + (.6 + m * 1.6) * G(x, y, 0, -22, 12, 9) - (11 + m * 3) * G2(x, y, 33, -3, 21, 12) - (2.4 + m * 1.8) * G2(x, y, 16, -6, 9, 12);         // 眉骨、眼窩
    v += 10.5 * G2(x, y, EX, EY + 1, 18, 10.5) - 1.8 * G2(x, y, EX - 2, EY + 13, 18, 3.5) - (2.2 + m) * Math.exp(-(((y - (EY - 11 - 3 * Math.cos((a - EX) / 14))) / 2.2) ** 2)) * G2(x, 0, EX, 0, 19, 1); // 眼球、臥蠶、眼褶
    // 鼻
    const t = clamp((y + 24) / 74), h = (6 + 19 * Math.pow(t, 1.35)) * ns * (1 - sm(49, 65, y)) * sm(-34, -14, y), wn = 6.2 + 4.2 * t * t; v += h * Math.exp(-Math.pow(a / wn, 2.3)); v += 7.5 * ns * G(x, y, 0, 49, 8.5, 7.5) + 8.2 * ns * G2(x, y, 12, 53, 5, 5.4) - 2.6 * G2(x, y, 17.5, 52, 2.4, 7) - 5 * G2(x, y, 7.2, 60.5, 4, 2) + 2.5 * G(x, y, 0, 58, 3.2, 4);
    // 口輪、唇、頦
    v += 6.5 * G(x, y, 0, MY, 27, 17) - 2 * G(x, y, 0, 70, 2.8, 5.5) + 1.1 * G2(x, y, 5, 70, 2.2, 6); const q = Math.max(0, 1 - (x / lw) ** 2), s = Math.sqrt(q); v += 4.2 * s * Math.exp(-(((y - Y + 4) / 3.6) ** 2)) + 5.6 * lf * s * Math.exp(-(((y - Y - 5.4) / 4.4) ** 2)) - 5 * Math.exp(-(((y - Y - .9 * Math.cos(x / 5)) / 1.25) ** 2)) * Math.pow(q, .3) - .7 * G2(x, y, lw + 1, MY - sml, 4, 3.4) - 4.2 * G(x, y, 0, 98, 17, 4.6) + (6 + m * 2) * G(x, y, 0, 113, 15 + m * 4, 9);
    // 顴骨、頰、法令
    v += (5.5 + m) * G2(x, y, 55, 24, 19, 11) - (3.4 + m * 2) * G2(x, y, 57, 60, 13, 19) - .7 * Math.exp(-(((a - 19 - (y - 52) * .36) / 3) ** 2)) * G(0, y, 0, 64, 1, 13) - 3 * G2(x, y, 76, -34, 11, 22) + (f.cleft || 0) * -2 * G(x, y, 0, 116, 1.6, 6); return v; };
  return { z, w, my };
}
const setFace = f => { F = field(f); F.a = turn * .012; F.c = Math.cos(F.a); F.s = Math.sin(F.a); };
const M = (x, y) => { const z = Math.max(0, F.z(x, y)); return [x * F.c + z * F.s, y]; };
const lin1 = v => Math.pow(v / 255, 2.2), lc = c => rgb(c).map(lin1), box = (a, w, h, r) => { let s = a; for (let p = 0; p < 2; p++) { const b = new Float32Array(a.length), c = new Float32Array(a.length), n = 1 / (2 * r + 1); for (let y = 0; y < h; y++) { let q = 0; for (let x = -r; x <= r; x++) q += s[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[y * w + x] = q * n; q += s[y * w + Math.min(w - 1, x + r + 1)] - s[y * w + Math.max(0, x - r)]; } } for (let x = 0; x < w; x++) { let q = 0; for (let y = -r; y <= r; y++) q += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = q * n; q += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } } s = c; } return s; };
function skinLayer(f) {
  const S = 3, X0 = -112, Y0 = -132, w = 224 * S, h = 266 * S, N = w * h, z = new Float32Array(N), al0 = new Float32Array(N), xs = new Float32Array(N), n1 = new Float32Array(N), n2 = new Float32Array(N), n3 = new Float32Array(N);
  for (let j = 0, i = 0; j < h; j++) { const y = Y0 + j / S, wy = F.w(y); for (let k = 0; k < w; k++, i++) { const X = X0 + k / S; let x = X / F.c; for (let t = 0; t < 7; t++) x = x * .4 + .6 * (X - Math.max(0, F.z(x, y)) * F.s) / F.c; xs[i] = x; z[i] = Math.max(0, F.z(x, y)); al0[i] = y > 129.5 ? 0 : clamp((wy - Math.abs(x)) * 1.6) * clamp((129.5 - y) * 1.6); n1[i] = R() - .5; n2[i] = R() - .5; n3[i] = R() - .5; } }
  const pore = box(n1, w, h, 1), mott = box(n2, w, h, 9), mot2 = box(n3, w, h, 26), zb = box(z, w, h, 15), zb2 = box(z, w, h, 40);
  const L = [-.4, -.5, f.male ? .78 : .95], ll = Math.hypot(...L).toFixed(6); for (let i = 0; i < 3; i++) L[i] /= ll; const lx = L[0] / L[2], ly = L[1] / L[2]; let sh = new Float32Array(N).fill(1);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) { if (!al0[i]) continue; let s = 1; for (let t = 3; t < 46; t += 2.2) { const a = Math.round(k + lx * t * S), b = Math.round(j + ly * t * S); if (a < 0 || b < 0 || a >= w || b >= h) break; s = Math.min(s, 1 - clamp((z[b * w + a] - z[i] - t + .6) / (1.4 + t * .16))); if (s <= 0) break; } sh[i] = f.male ? .12 + s * .88 : .34 + s * .66; } sh = box(sh, w, h, f.male ? 4 : 7);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), im = cx.createImageData(w, h), D = im.data, sk = lc(f.skin), red = lc(f.blushC || '#c8505a'), lip = lc(f.lip.c), lid = lc(f.lid), stub = lc('#3a4656'), lw = f.lip.w, lf = f.lip.f, rimc = lc(f.rimc || '#a8c8ff');
  for (let j = 0, i = 0; j < h; j++) { const y = Y0 + j / S; for (let k = 0; k < w; k++, i++) { const A = al0[i]; if (!A) continue; const x = xs[i], a = Math.abs(x), l = Math.max(0, i - 1), r = Math.min(N - 1, i + 1), u = Math.max(0, i - w), d = Math.min(N - 1, i + w), pk = f.male ? 1.25 : .5, Y = F.my(x);
      const q = Math.max(0, 1 - (x / lw) ** 2), ut = Y - 8.2 * Math.pow(q, .75) * (1 - .22 * Math.exp(-((x / 3.4) ** 2))) , lb = Y + 11 * lf * Math.pow(q, .62), lm = q > 0 ? sm(ut - .9, ut + .9, y) * (1 - sm(lb - 1.1, lb + 1.1, y)) : 0;
      let gx = (z[r] - z[l]) * S / 2 + (pore[r] - pore[l]) * pk * (1 - lm), gy = (z[d] - z[u]) * S / 2 + (pore[d] - pore[u]) * pk * (1 - lm); if (lm > 0) gx += Math.sin(x * 2.6 + mott[i] * 30) * .13 * lm;
      const nl = 1 / Math.sqrt(gx * gx + gy * gy + 1), nx = -gx * nl, ny = -gy * nl, nz = nl, dl = nx * L[0] + ny * L[1] + nz * L[2], s = sh[i], ao = clamp(1 - Math.max(0, zb[i] - z[i]) * .05 - Math.max(0, zb2[i] - z[i]) * .012, .35, 1);
      // 膚色
      const ch = G2(x, y, 52, 36, 21, 15) * f.blush * 1.25 + G(x, y, 0, 50, 13, 8) * .16 + G2(x, y, 13, 55, 6, 6) * .15 + G(x, y, 0, 116, 16, 8) * .08 + G2(x, y, 88, 4, 8, 26) * .2, nos = G2(x, y, 7, 60.5, 3.6, 1.7) * .78, mo = 1 + mott[i] * 1.1 + mot2[i] * 1.6, ld = clamp(G2(x, y, EX + 3, EY - 7, 21, 9) * f.shadow * 1.15), un = G2(x, y, EX - 5, EY + 15, 17, 6) * .16, st = f.male ? clamp((G2(x, y, 38, 104, 38, 22) + G(x, y, 0, 70, 24, 6) * .7) * (1 - lm)) * (f.stub ?? .11) : 0, al = [0, 1, 2].map(c => { let v = sk[c] * mo; v += (red[c] - v) * ch * .75; v += (lid[c] * .8 - v) * ld * .7; v += (lid[c] * .5 - v) * un; v += (stub[c] - v) * st; return (v + (lip[c] * (y > Y ? 1.04 : .8) - v) * lm * .88) * (1 - nos * (c ? 1 : .86)); });
      const sp0 = Math.max(0, nx * (L[0] / 1.35) + ny * (L[1] / 1.35) + nz * ((L[2] + 1) / 1.35) / 1.27 * 1.0), hx = L[0], hy = L[1], hz = L[2] + 1, hl = 1 / Math.hypot(hx, hy, hz), nh = Math.max(0, (nx * hx + ny * hy + nz * hz) * hl), oil = .55 + .5 * G(x, y, 0, 20, 14, 46) + .3 * G(x, y, 0, -58, 44, 22) + pore[i] * .9, sp = (Math.pow(nh, 22) * .075 * oil + Math.pow(nh, 70) * .06 * oil + lm * Math.pow(nh, 48) * .3) * s; void sp0;
      const rim = Math.pow(1 - nz, 2.2) * Math.max(0, nx * .8 + .1), fil = clamp(nx * .55 - ny * .1 + nz * .55 + .1), top = .5 - ny * .5, wr = [.42, .2, .13], O = i * 4;
      for (let c = 0; c < 3; c++) { const df = Math.pow(clamp((dl + wr[c]) / (1 + wr[c])), 1.15) * (c ? s : Math.pow(s, .62)), amb = [.2, .21, .27][c] * (.55 + .6 * top) + [.13, .14, .2][c] * fil + (ny > 0 ? ny * [.2, .09, .06][c] : 0), key = [1.16, 1.08, 1.0][c]; let v = al[c] * (df * key + amb * Math.pow(ao, c ? 1.25 : .9)) + sp * [1, .97, .95][c] + rim * rimc[c] * .3; v = v * 1.02; v = v / (1 + Math.max(0, v - .62) * .55); D[O + c] = Math.pow(clamp(v), 1 / 2.2) * 255 + (n2[i] * 3); } D[O + 3] = A * 255; } }
  cx.putImageData(im, 0, 0); return [cv, X0, Y0, w / S, h / S];
}
const faceShape = f => { const a = []; for (let y = -128; y <= 129.5; y += 2) a.push([F.w(y) * F.c, y]); return poly([...a, ...a.map(([x, y]) => [-x, y]).reverse()], 1); };
// 眼睛：眼球明暗、虹膜紋理、眼瞼厚度、睫毛根部
function eye(s, f) {
  const e = f.eye, w = e.w, X = (x, y) => { const q = M(EX * s + s * x, EY + y); return [q[0], EY + y]; }, h = e.h, tl = e.tilt;
  const up = [[-w * .5, 3.4], [-w * .36, -h * .26], [-w * .1, -h * .58], [w * .18, -h * .58], [w * .38, -h * .36], [w * .52, -tl * .5]].map(p => X(...p)), lo = [[w * .52, -tl * .5], [w * .36, h * .2], [w * .08, h * .38], [-w * .24, h * .34], [-w * .5, 3.4]].map(p => X(...p)), P = shape(up, lo), [ix, iy] = X((e.look || 0) * s, -h * .1), r = e.r;
  blur(1.6, () => { g.globalAlpha = .5; line(P, '#5a2a2c', 2.4); });
  fill(P, '#e3d9d6'); clip(P, () => {
    g.fillStyle = rad(ix, iy, w * .62, [0, '#f0eae7'], [.5, '#dfd4d0'], [.85, '#a98f8d'], [1, '#7d5f60']); g.fillRect(ix - 60, iy - 40, 120, 80);
    for (let i = 0; i < 9; i++) { g.globalAlpha = .13; const q = i % 2 ? 1 : -1, y = rr(-4, 6); taper([[ix + q * w * .52, iy + y], [ix + q * w * .4, iy + y + rr(-2, 2)], [ix + q * w * .27, iy + y * .6]], .8, '#b03a3a', .01); } g.globalAlpha = 1;
    blur(.7, () => { g.fillStyle = '#15121a'; g.beginPath(); g.arc(ix, iy, r * 1.02, 0, 7); g.fill(); }); g.fillStyle = rad(ix, iy, r, [0, mix(e.c, '#1a1210', .35)], [.4, mix(e.c, '#d8c0a0', .18)], [.72, e.c], [.92, mix(e.c, '#08080e', .62)], [1, '#0c0b12']); g.beginPath(); g.arc(ix, iy, r * .97, 0, 7); g.fill();
    for (let i = 0; i < 110; i++) { const a = R() * 6.283, p = rr(.38, .5), q = rr(.62, .94); g.globalAlpha = rr(.08, .36); line(poly([[ix + Math.cos(a) * r * p, iy + Math.sin(a) * r * p], [ix + Math.cos(a + .05) * r * q, iy + Math.sin(a + .05) * r * q]]), R() < .5 ? mix(e.c, '#ffffff', .6) : '#0b0910', .35); } g.globalAlpha = 1;
    blur(2, () => { g.globalAlpha = .5; g.globalCompositeOperation = 'screen'; g.fillStyle = mix(e.c, '#ffe8c8', .3); g.beginPath(); g.ellipse(ix + r * .22, iy + r * .48, r * .5, r * .24, -.3, 0, 7); g.fill(); }); g.fillStyle = '#050408'; g.beginPath(); g.arc(ix, iy, r * .37, 0, 7); g.fill();
    blur(1.7, () => { g.globalAlpha = .72; fill(ribbon(up.map(([x, y]) => [x, y + 1.4]), () => 3), '#1b1114'); }); blur(1, () => { g.globalAlpha = .5; line(curve(lo), '#7a4444', 1.6); });
    g.fillStyle = 'rgba(255,255,255,.93)'; g.beginPath(); g.ellipse(ix - r * .3, iy - r * .34, r * .17, r * .21, -.4, 0, 7); g.fill(); g.globalAlpha = .4; g.beginPath(); g.ellipse(ix + r * .36, iy - r * .2, r * .08, r * .11, 0, 0, 7); g.fill(); g.globalAlpha = 1; });
  { const [ax, ay] = X(-w * .45, 3); blur(.5, () => { g.fillStyle = '#c98780'; g.beginPath(); g.ellipse(ax, ay, 2.3, 1.5, 0, 0, 7); g.fill(); }); }
  g.globalAlpha = .5; line(poly(samp(lo, 40).map(([x, y]) => [x, y + .7])), mix(f.skin, '#c07068', .45), 1.3); g.globalAlpha = .55; line(curve(lo), '#4a2a2a', .5); g.globalAlpha = 1;
  // 上瞼緣與睫毛
  const wing = [...up, X(w * .6, -tl * .5 - 1.6 - e.wing)], q = samp(up, 60); blur(.35, () => fill(ribbon(wing, t => (.35 + e.lash * Math.sin(Math.PI * Math.min(1, t * .8 + .04))) * (t > .88 ? (1 - t) / .12 : 1)), '#17100f'));
  for (let i = 0; i < e.n; i++) { const t = (i + R() * .7) / e.n, p = q[Math.min(60, 4 + t * 56 | 0)], k = e.len * (.45 + t * .75), o = (t - .3) * 1.1; g.globalAlpha = .85; taper([p, [p[0] + s * o * k * .5, p[1] - k * .3], [p[0] + s * o * k * 1.15, p[1] - k * .92]], .75, '#130c0c', .01); }
  const v = samp(lo, 40); for (let i = 0; i < e.n * .7; i++) { const t = R(), p = v[4 + t * 30 | 0], k = e.len * .4; g.globalAlpha = .45; taper([p, [p[0] + s * (.7 - t) * k * .6, p[1] + k * .5], [p[0] + s * (.8 - t) * k * 1.2, p[1] + k]], .5, '#2a1a18', .01); } g.globalAlpha = 1;
  // 眉：逐根
  const b = f.brow, bp = samp([[-w * .52, -b.y + b.in], [-w * .1, -b.y - b.arch * .6], [w * .36, -b.y - b.arch], [w * .8, -b.y + b.out]].map(p => X(...p)), 60), bw = t => b.w / 2 * Math.min(1, .55 + t * 2.2) * Math.pow(1 - t, .55); blur(1.8, () => { g.globalAlpha = .42; fill(ribbon(bp, t => bw(t) * .9, 60), b.c); });
  for (let i = 0; i < 210; i++) { const t = Math.pow(R(), .9) * .97, p = bp[t * 60 | 0], n = bp[Math.min(60, (t * 60 | 0) + 5)], o = rr(-1, 1) * bw(t), L = rr(3.6, 7) * (1 - t * .3), dx = (n[0] - p[0]), dy = n[1] - p[1], l = Math.hypot(dx, dy) || 1, ry = (o > 0 ? -.42 : .2) - (1 - t) * .3 * (t < .25 ? 2 : 0); g.globalAlpha = rr(.35, .85); taper([[p[0], p[1] + o], [p[0] + dx / l * L * .5, p[1] + o + dy / l * L * .5 + ry * L * .35], [p[0] + dx / l * L, p[1] + o + dy / l * L + ry * L * .5]], .75, mix(b.c, '#000000', rr(0, .4)), .01); } g.globalAlpha = 1;
}
function face(f) {
  setFace(f); const sk = f.skin, sd = mix(sk, '#8a3c40', .5);
  mir(s => { const q = shape([[82, -16], [93, -23], [99, -4], [94, 24], [82, 38]]); fill(q, lin(82, 0, 100, 0, sd, mix(sk, s < 0 ? '#ffffff' : '#a05050', .12))); blur(1.2, () => { line(curve([[88, -12], [94, -8], [93, 10], [87, 22]]), al('#6a2a30', .7), 1.8); line(curve([[86, -2], [90, 4], [86, 12]]), al('#6a2a30', .6), 1.8); }); });
  const [c, x, y, w, h] = skinLayer(f); save(() => { g.shadowColor = 'rgba(30,8,18,.6)'; g.shadowBlur = 9 * K; g.shadowOffsetY = 6 * K; g.drawImage(c, x, y, w, h); }); for (const s of [-1, 1]) eye(s, f);
}
