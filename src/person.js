// 原創修士的身形、五官、髮型與衣袍。單位與 models.js 相同，正面朝 +x。
import * as THREE from 'three';
import { heroMat, skinMats } from './heroMat.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), gauss = (x, w) => Math.exp(-x * x / (w * w));
// 手機用較少的面數
const LITE = matchMedia('(pointer: coarse)').matches || location.search.includes('lite');
const build = (pos, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
// 漸細的帶狀管：髮束、衣領、滾邊、飄帶共用。flat 越小越扁
export function strand(pts, r0, r1 = .004, { seg = 8, rad = 5, flat = .34, belly = 0 } = {}) {
  if (LITE) { seg = Math.max(4, Math.ceil(seg * .55)); rad = Math.max(3, Math.min(6, rad - 1)); }
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p))), pos = [], idx = [], uv = [], uo = Math.abs(Math.sin(pts[0][2] * 91 + pts.at(-1)[1] * 37)) * 3;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = c.getPoint(t), tan = c.getTangent(t), out = V(p.x, 0, p.z); if (out.lengthSq() < 1e-4) out.set(1, 0, 0); out.normalize(); const side = tan.clone().cross(out); if (side.lengthSq() < 1e-4) side.set(0, 0, 1); side.normalize(); const n = side.clone().cross(tan).normalize(), r = r0 + (r1 - r0) * t + belly * Math.sin(t * Math.PI);
    for (let k = 0; k < rad; k++) { const a = k / rad * Math.PI * 2, q = p.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(n, Math.sin(a) * r * flat); pos.push(q.x, q.y, q.z); uv.push(uo + Math.abs(k / rad - .5) * r0 * 1.9, t); if (i < seg) { const A = i * rad + k, B = i * rad + (k + 1) % rad; idx.push(A, A + rad, B, B, A + rad, B + rad); } }
  }
  const g = build(pos, idx); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}
// ---- 頭部 ----
const HEAD = [.02, 2.68, 0];
const headGeo = (() => {
  const g = new THREE.SphereGeometry(1, LITE ? 26 : 36, LITE ? 22 : 30), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const low = clamp(-y - .05, 0, 1), f = clamp(x * 1.6, 0, 1), jaw = 1 - .43 * low ** 1.85;
    let X = x * .197 * (1 - .07 * low), Z = z * .177 * jaw; const Y = y * .255;
    X += f * (.03 * gauss(y + .2, .13) * gauss(z, .14) + .014 * gauss(y - .02, .2) * gauss(z, .1) - .004 * (gauss(y - .06, .13) * (gauss(z - .43, .2) + gauss(z + .43, .2))) + .009 * gauss(y + .22, .28) * (gauss(z - .5, .32) + gauss(z + .5, .32)) + .009 * gauss(y + .5, .08) * gauss(z, .2) + .013 * gauss(y + .84, .2) * gauss(z, .45) + .006 * gauss(y - .3, .15)); Z *= 1 + .035 * gauss(y + .26, .34) * f;
    p.setXYZ(i, X, Y, Z);
  }
  g.computeVertexNormals(); return g;
})();
// 臉部彩繪貼在頭型前側
const faceGeo = (() => {
  const s = headGeo, p = s.attributes.position, n = s.attributes.normal, keep = [], ix = s.index; for (let i = 0; i < ix.count; i += 3) { const t = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (t.every(k => p.getX(k) > .045)) keep.push(...t); }
  const g = new THREE.BufferGeometry(), a = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a.set([p.getX(i) + n.getX(i) * .0022, p.getY(i) + n.getY(i) * .0022, p.getZ(i) + n.getZ(i) * .0022], i * 3); uv.set([.5 - p.getZ(i) / .4, .5 + p.getY(i) / .56], i * 2); }
  g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('normal', n.clone()); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(keep); return g;
})();
function paintFace({ iris = '#4b6f96', soft = 0, brow = '#1b1b24', lip = '#b8685f', open = 15, tilt = 0, thick = 7, shadow = '#8a4a4a', mark, beard, scar }) {
  const c = document.createElement('canvas'); const Q = LITE ? 1 : 2; c.width = c.height = 512 * Q; const g = c.getContext('2d'); g.scale(Q, Q); g.lineCap = g.lineJoin = 'round';
  const blob = (x, y, rx, ry, col) => { g.save(); g.translate(x, y); g.scale(rx, ry); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  // 柔和立體感：顴骨下、鼻側、髮際與下頜的陰影，額頭與鼻梁提亮
  for (const s of [-1, 1]) { blob(256 + s * 150, 330, 62, 120, 'rgba(170,104,86,.05)'); blob(256 + s * 21, 262, 13, 52, 'rgba(160,100,86,.13)'); blob(256 + s * 36, 214, 26, 20, 'rgba(150,94,86,.09)'); blob(256 + s * 84, 300, 60, 34, 'rgba(255,240,230,.12)'); }
  blob(256, 110, 190, 40, 'rgba(130,84,72,.18)'); blob(256, 176, 70, 36, 'rgba(255,244,234,.22)'); blob(256, 404, 30, 14, 'rgba(255,240,228,.24)'); blob(256, 452, 120, 34, 'rgba(150,92,78,.07)');
  for (const s of [-1, 1]) {
    blob(256 + s * 104, 316, 54, 32, soft ? 'rgba(226,120,116,.2)' : 'rgba(190,100,80,.1)'); g.save(); g.translate(256 + s * 92, 246); g.scale(s, 1); g.rotate(-.05 - tilt);
    blob(4, -10, 66, 32, shadow + (soft ? '34' : '1e'));
    const w = 43, o = open, eye = () => { g.beginPath(); g.moveTo(-w, 7); g.bezierCurveTo(-w * .55, -o * 1.25, w * .35, -o * 1.5, w, -5); g.bezierCurveTo(w * .55, o * .95, -w * .45, o * 1.05, -w, 7); g.closePath(); };
    g.save(); eye(); g.clip(); const wg = g.createLinearGradient(0, -o, 0, o); wg.addColorStop(0, '#b9c2cf'); wg.addColorStop(.5, '#fbfcff'); g.fillStyle = wg; g.fillRect(-60, -40, 120, 80);
    const r = o * 1.22, q = g.createRadialGradient(0, 4, 2, 0, -2, r); q.addColorStop(0, '#ffffff'); q.addColorStop(.25, iris); q.addColorStop(.8, iris); q.addColorStop(1, '#10131c'); g.fillStyle = q; g.beginPath(); g.arc(1, -2, r, 0, 7); g.fill(); g.fillStyle = '#0a0c13'; g.beginPath(); g.arc(1, -2, r * .42, 0, 7); g.fill(); g.fillStyle = 'rgba(8,10,18,.4)'; g.fillRect(-60, -o * 1.5, 120, o * .7); g.fillStyle = '#fff'; g.beginPath(); g.arc(-6, -o * .5, r * .24, 0, 7); g.arc(8, o * .3, r * .11, 0, 7); g.fill(); g.restore();
    g.fillStyle = '#12121a'; g.beginPath(); g.moveTo(-w - 2, 9); g.bezierCurveTo(-w * .55, -o * 1.35 - 2, w * .35, -o * 1.6 - 3, w + 11 + soft * 5, -13 - soft * 5); g.bezierCurveTo(w * .6, -o * .95, -w * .4, -o * .95 - 1, -w - 2, 9); g.fill(); if (soft) { g.strokeStyle = '#12121a'; g.lineWidth = 2.4; for (const [a, b] of [[24, 9], [34, 11], [43, 12]]) { g.beginPath(); g.moveTo(a, -o * 1.2 + (a - 24) * .4); g.lineTo(a + b, -o * 1.2 - 9 + (a - 24) * .3); g.stroke(); } }
    g.strokeStyle = 'rgba(95,45,45,.6)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(-w * .7, -o * .9 - 5); g.quadraticCurveTo(w * .1, -o * 1.75 - 7, w * .95, -o - 6); g.stroke(); g.strokeStyle = 'rgba(70,35,40,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w * .85, 1); g.quadraticCurveTo(w * .3, o * 1.05, -w * .4, o * .95); g.stroke();
    // 眉：由粗到細的筆鋒
    g.fillStyle = brow; g.beginPath(); g.moveTo(-w + 2, -44 + tilt * 60); g.quadraticCurveTo(4, -62 - thick, w + 18, -47 - tilt * 40); g.quadraticCurveTo(4, -58 + thick * .5, -w + 4, -44 + thick + tilt * 60); g.fill(); g.restore();
  }
  // 鼻與唇
  g.strokeStyle = 'rgba(140,75,60,.55)'; g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.arc(256 + s * 11, 318, 5, .3, 2.6); g.stroke(); } blob(256, 324, 26, 7, 'rgba(120,60,50,.35)'); blob(256, 268, 7, 40, 'rgba(255,240,225,.35)');
  const lw = soft ? 35 : 40, ly = 366; g.fillStyle = lip; g.beginPath(); g.moveTo(256 - lw, ly); g.quadraticCurveTo(243, ly - 11, 256, ly - 6); g.quadraticCurveTo(269, ly - 11, 256 + lw, ly); g.quadraticCurveTo(256, ly + (soft ? 21 : 14), 256 - lw, ly); g.fill(); g.strokeStyle = 'rgba(70,20,25,.8)'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(256 - lw - 2, ly - 1); g.quadraticCurveTo(256, ly + 5, 256 + lw + 2, ly - 1); g.stroke(); blob(256, ly + 9, 13, 4, 'rgba(255,225,215,.6)'); blob(256, ly + 27, 24, 6, 'rgba(110,55,45,.3)');
  if (scar) { g.strokeStyle = '#a5574c'; g.lineWidth = 5; g.beginPath(); g.moveTo(338, 205); g.lineTo(362, 318); g.stroke(); }
  if (beard) { g.strokeStyle = beard; for (let i = 0; i < 230; i++) { const a = (i / 229 - .5) * 2, x = 256 + a * 104, y = 352 + (1 - a * a) * 62 + (i * 37 % 30) - 10; if (Math.abs(x - 256) < 36 && y < 388) continue; g.globalAlpha = .55; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + a * 5, y + 15); g.stroke(); } g.globalAlpha = 1; g.lineWidth = 7; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(258, 345); g.quadraticCurveTo(256 + s * 28, 344, 256 + s * 46, 366); g.stroke(); } }
  if (mark) mark(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function faceMesh(f) { const m = new THREE.Mesh(faceGeo, new THREE.MeshStandardMaterial({ map: f.tex ||= paintFace(f), emissiveMap: f.tex, transparent: true, roughness: .54, emissive: 0x33231d, envMap: heroMat.envMap, envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: -1 })); skinMats.push(m.material); m.position.set(...HEAD); return m; }

// ---- 髮型 ----
const capGeo = (() => { const g = new THREE.SphereGeometry(1, LITE ? 26 : 40, LITE ? 14 : 22), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), line = x > 0 ? .52 + .2 * x - .42 * Math.abs(z) : -.72, k = clamp((y - line) * 7 + .5, 0, 1), a = Math.atan2(z, x), r = .8 + k * (.31 + .018 * Math.cos(a * 20)); p.setXYZ(i, x * .2 * r - .012, y * .262 * r + .008, z * .186 * r); } g.computeVertexNormals(); return g; })();
const at = pts => pts.map(([x, y, z]) => [x + HEAD[0], y + HEAD[1], z]);
function hairParts(style, c, hi) {
  const o = [[capGeo, c, HEAD]], S = (pts, r0, r1, opt, col = c) => o.push([strand(at(pts), r0, r1, opt), col]), both = f => { f(1); f(-1); };
  // 背後長髮：多束波浪，明暗相間
  const back = (n, len, w, wave = .05, r = .05) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) * 2 - 1 : 0, L = len * (1 - .16 * t * t) * (1 - (i % 3) * .05), z = t * w; S([[-.13, .12, z * .75], [-.21, -.12, z], [-.27 - (i % 2) * .02, -L * .5, z * 1.15 + wave * Math.sin(i)], [-.31, -L * .8, z * 1.2 - wave * Math.cos(i * 2)], [-.26 - (i % 2) * .05, -L, z * 1.1 + wave * Math.sin(i * 3)]], r, .008, { seg: 9, belly: .012 }, i % 3 === 1 ? hi : c); } };
  const lock = (s, len, x = .1, r = .05) => { S([[x, .17, s * .125], [x + .05, .03, s * .178], [x + .035, -len * .55, s * .195], [x + .06, -len, s * .17]], r, .004, { seg: 8 }); S([[x - .03, .15, s * .15], [x + .005, 0, s * .19], [x - .02, -len * .6, s * .215], [x + .01, -len * .86, s * .2]], r * .8, .004, { seg: 7 }, hi); };
  const fringe = (list) => list.forEach(([z0, z1, y1, r = .038], i) => S([[.12, .235, z0 * .5], [.186, .185, z0], [.212, .11, (z0 + z1) / 2], [.205, y1, z1]], r, .003, { seg: 7 }, i % 3 === 1 ? hi : c));
  const bun = (x, y, z, r) => { o.push(['sph', c, [HEAD[0] + x, HEAD[1] + y, z], [r, r * .95, r]]); for (let i = 0; i < 5; i++) { const a = i * 1.257, k = r * .98; S(Array.from({ length: 5 }, (_, j) => { const b = a + j * .42, h = (j / 4 - .5) * 1.5; return [x + Math.cos(b) * k * Math.cos(h), y + Math.sin(h) * k, z + Math.sin(b) * k * Math.cos(h)]; }), .017, .01, { seg: 6, rad: 4 }, hi); } };
  const tail = (len, n = 6, sp = .07) => { for (let i = 0; i < n; i++) { const a = i / n * 6.28, z = Math.cos(a) * sp, x = Math.sin(a) * sp * .5; S([[-.14, .25, z * .4], [-.27 + x, .3, z * .8], [-.4 + x, .06, z * 1.4], [-.43 + x, -len * .5, z * 2], [-.36 + x * 2, -len * (1 - (i % 3) * .07), z * 1.6]], .05, .006, { seg: 9, belly: .012 }, i % 3 === 1 ? hi : c); } };
  const braid = (s, len) => { const n = 9; for (let i = 0; i < n; i++) { const t = i / (n - 1); o.push(['sph', i % 2 ? hi : c, [HEAD[0] + .02 + Math.sin(t * 2.2) * .23, HEAD[1] - .12 - t * len, s * (.17 + Math.sin(t * 3) * .07)], [.047 - t * .018, .062, .042 - t * .014], [i % 2 ? .5 : -.5, 0, 0]]); } };
  if (style === 'sword') { tail(1.35, 7); both(s => { lock(s, .42); }); fringe([[.05, .115, .03], [-.03, -.105, .0], [.1, .15, .06], [-.09, -.148, .05]]); }
  if (style === 'flame') { back(9, 1.45, .17); bun(-.05, .29, 0, .095); both(s => { bun(-.08, .22, s * .13, .065); lock(s, .6); S([[-.06, .3, s * .05], [-.02, .43, s * .17], [-.12, .4, s * .27], [-.14, .24, s * .19]], .024, .02, { seg: 9 }); }); fringe([[.02, .09, .09], [-.02, -.09, .09], [.07, .14, .05], [-.07, -.14, .05]]); }
  if (style === 'rough') { bun(-.08, .27, 0, .085); for (let i = 0; i < 9; i++) { const t = i / 4 - 1; S([[-.12, .1, t * .15], [-.22, -.08, t * .2], [-.25 - (i % 2) * .05, -.32 - (i % 3) * .07, t * .27]], .05, .006, { seg: 6 }, i % 2 ? hi : c); } both(s => braid(s, .45)); fringe([[.08, .15, .08, .024], [-.08, -.15, .1, .024]]); for (const z of [-.05, 0, .05]) S([[.15, -.225, z], [.17, -.31, z * .8], [.15, -.4 - (z ? 0 : .05), z * .4]], .032, .004, { seg: 5 }, z ? c : hi); }
  if (style === 'wind') { back(8, 1.15, .16, .09); bun(-.1, .24, 0, .07); both(s => lock(s, .5, .09)); braid(1, .55); fringe([[.09, -.02, .08], [.05, -.09, .05], [.1, .05, .1], [-.05, -.15, .04], [.12, .155, .03]]); }
  if (style === 'shadow') { tail(.95, 5, .055); both(s => lock(s, .3, .1, .03)); fringe([[.1, .02, .02, .025], [.06, -.05, -.01, .027], [.02, -.1, -.03, .026], [.12, .09, .05], [-.06, -.15, -.02, .024], [.13, .16, .03]]); }
  if (style === 'herb') { back(8, 1.3, .16, .035); braid(-1, .72); lock(1, .62); bun(-.11, .19, .06, .072); fringe([[.02, .1, .09], [.0, -.09, .08], [.07, .145, .05], [-.06, -.145, .05]]); }
  if (style === 'storm') { tail(.85, 8, .1); for (let i = 0; i < 9; i++) { const a = i / 8 * 2.6 - 1.3; S([[-.05 - Math.cos(a) * .06, .19, Math.sin(a) * .15], [-.13 - Math.cos(a) * .1, .31 + (i % 2) * .05, Math.sin(a) * .25], [-.25 - Math.cos(a) * .12, .33 + (i % 2) * .09, Math.sin(a) * .36]], .046, .003, { seg: 5 }, i % 2 ? hi : c); } both(s => lock(s, .26, .1, .028)); fringe([[.08, .13, .03, .026], [.03, .05, .06, .024], [-.03, -.06, .02, .026], [-.09, -.14, .04, .026]]); }
  if (style === 'snow') { back(11, 1.75, .18, .02, .055); both(s => { lock(s, .72, .1, .03); }); fringe([-.13, -.085, -.04, .005, .05, .095, .135].map(z => [z * .9, z, .085, .024])); }
  return o;
}

// ---- 衣袍 ----
const PROF = [[.74, .05], [.67, .2], [.56, .55], [.42, 1.02], [.3, 1.36], [.262, 1.56]];
const radius = (y, prof = PROF) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][1]) { const [a, b] = [prof[i - 1], prof[i]], t = (y - a[1]) / (b[1] - a[1]); return a[0] + (b[0] - a[0]) * t; } return prof.at(-1)[0]; };
const fold = (a, y, n = 11) => 1 + (Math.cos(a * n) * .055 + Math.cos(a * n * 2.3 + 1) * .022) * clamp(1 - y / 1.5, 0, 1);
function shell(gap, grow = 1, y0 = .05, n = 11, seg = LITE ? 36 : 56) {
  const rows = LITE ? 6 : 12, pos = [], idx = []; for (let j = 0; j <= rows; j++) { const y = y0 + (1.56 - y0) * j / rows; for (let i = 0; i <= seg; i++) { const a = gap / 2 + (Math.PI * 2 - gap) * i / seg, r = radius(y) * grow * fold(a, y, n); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); if (j < rows && i < seg) { const A = j * (seg + 1) + i, B = A + seg + 1; idx.push(A, B, A + 1, A + 1, B, B + 1); } } } return build(pos, idx);
}
const onRobe = (a, y, k = 1.03) => { const r = radius(y) * k * fold(a, y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
const curl = (a, y, s, dir = 1, lift = 1.055) => strand(Array.from({ length: 9 }, (_, i) => { const t = i / 8, q = .3 + t * 5.2, r = s * (1 - t * .75); return onRobe(a + dir * (Math.cos(q) * r + t * s * .4) / radius(y), y + Math.sin(q) * r, lift); }), .011, .006, { seg: 14, rad: 4, flat: .5 });
const hem = (gap, y, grow, r) => strand(Array.from({ length: 34 }, (_, i) => { const a = gap / 2 + (Math.PI * 2 - gap) * i / 33, q = radius(y) * grow * fold(a, y); return [Math.cos(a) * q, y, Math.sin(a) * q]; }), r, r, { seg: 66, rad: 4, flat: .5 });
const BODY = [[.255, 1.6], [.27, 1.7], [.3, 1.92], [.325, 2.12], [.29, 2.27], [.16, 2.37], [.1, 2.44]], bodyR = y => radius(y, BODY);
const torso = (() => { const g = new THREE.LatheGeometry([[.255, 0], [.27, .1], [.3, .32], [.325, .52], [.29, .67], [.16, .77], [.1, .84]].map(([r, y]) => new THREE.Vector2(r, y)), 32); return g; })();
const sleeveGeo = (() => { const g = new THREE.LatheGeometry([[.33, 0], [.31, .05], [.24, .28], [.165, .55], [.13, .78], [.12, .92]].map(([r, y]) => new THREE.Vector2(r, y)), 26), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + Math.cos(Math.atan2(z, x) * 7) * .08 * (1 - y / .92); p.setX(i, x * k + (x < 0 ? x * .35 * (1 - y / .92) : 0)); p.setZ(i, z * k); } g.computeVertexNormals(); return g; })();
export const hand = (c, x, y, z, grip = 1) => [['sph', c, [x, y, z], [.062, .042, .05]], ...[0, 1, 2, 3].map(i => [strand([[x + .04, y + .012, z - .036 + i * .024], [x + .085, y + (grip ? .012 : -.004), z - .038 + i * .025], [x + (grip ? .07 : .13), y - (grip ? .045 : .018), z - .036 + i * .024]], .0135, .009, { seg: 4, rad: 4, flat: 1 }), c]), [strand([[x + .01, y, z + .04], [x + .055, y + .02, z + .065], [x + .085, y, z + .045]], .015, .01, { seg: 4, rad: 4, flat: 1 }), c]];
export function armParts({ robe, inner, trim, skin }) { return [['sph', robe, [.02, -.03, -.03], [.13, .115, .12]], [sleeveGeo, robe, [.7, -.13, 0], [.76, .86, .64], [0, 0, 1.4]], [sleeveGeo, inner, [.735, -.13, 0], [.56, .8, .48], [0, 0, 1.4]], ['tor', trim, [.69, -.17, 0], [.205, .285, .4], [0, Math.PI / 2 - .17, 0]], ['tor', trim, [.63, -.15, 0], [.195, .272, .2], [0, Math.PI / 2 - .17, 0]], ...hand(skin, .8, -.09, 0)]; }

export function personParts({ robe, inner, trim, under = inner, accent = trim, skin = 0xf3d6bd, hair = 0x14151d, shine = 0x2e3446, style, broad = 1, motif = 1, jade = 0x9fe6c8 }) {
  const p = [[shell(0, .93, .03, 9), under], [shell(.95, 1.03, .09), robe], [hem(.95, .11, 1.045, .03), trim], [hem(.95, .19, 1.045, .011), accent]];
  // 開襟滾邊與雲紋刺繡
  for (const s of [-1, 1]) { const line = (off, r, c) => p.push([strand([.1, .3, .6, .9, 1.2, 1.5].map(y => onRobe(s * (.475 + off / radius(y)), y, 1.045)), r, r * .7, { seg: 14, rad: 4 }), c]); line(0, .03, trim); line(.055, .009, accent); if (motif) for (const [a, y, k] of [[.72, .5, .1], [.78, .78, .07], [1.02, .32, .1], [1.5, .4, .085], [2.1, .34, .1], [2.7, .42, .085]]) p.push([curl(s * a, y, k, s), accent]); p.push(['sph', 0x23242c, [.42, .05, s * .15], [.2, .06, .075]]); }
  // 垂帶、腰封、玉佩與流蘇
  p.push([strand([[.3, 1.52, 0], [.42, 1.1, .01], [.56, .6, 0], [.67, .24, .02]], .085, .1, { seg: 9, rad: 4, flat: .1 }), robe], [strand([[.315, 1.5, 0], [.435, 1.1, .01], [.575, .6, 0], [.685, .26, .02]], .055, .066, { seg: 9, rad: 4, flat: .1 }), trim], ...[-1, 1].flatMap(s => [[.36, .062], [.78, .056], [1.2, .05]].map(([a, k]) => [curl(s * a, 1.55, k, s, 1.17), accent])), ['cyl', trim, [0, 1.55, 0], [.283, .2, .3]], ['cyl', robe, [0, 1.55, 0], [.291, .1, .308]], ['tor', accent, [0, 1.65, 0], [.284, .3, .28], [Math.PI / 2, 0, 0]], ['tor', accent, [0, 1.45, 0], [.292, .308, .28], [Math.PI / 2, 0, 0]], ['gem', jade, [.3, 1.55, 0], [.03, .075, .065], [0, 0, 0], .5]);
  p.push([strand([[.25, 1.47, .16], [.31, 1.3, .2], [.35, 1.16, .21]], .008, .008, { seg: 4, rad: 4 }), accent], ['tor', jade, [.36, 1.1, .215], [.05, .06, .3], [0, 1.2, 0], .35], ...[-1, 0, 1].map(i => [strand([[.375, 1.04, .218], [.41 + i * .008, .92, .22 + i * .012], [.45, .8, .22 + i * .022]], .012, .005, { seg: 4, rad: 4 }), accent]));
  // 上身、三層交領、肩線
  p.push([torso, robe, [0, 1.6, 0], [broad, 1, 1.3 * broad]]); const zc = 1.3 * broad, col = (s, d, r, c) => p.push([strand([[2.42, 1.9], [2.385, 1.15], [2.3, .68], [2.16, .4], [1.98, .12], [1.8, -.2], [1.66, -.5]].map(([y, a]) => { const q = bodyR(y) * 1.035 + d; return [Math.cos(a) * q * broad, y, Math.sin(a) * s * q * zc]; }), r, r * .9, { seg: 18, rad: 6, flat: .2 }), c]); col(-1, .004, .07, inner); col(-1, .03, .04, trim); col(1, .036, .078, inner); col(1, .064, .044, trim); col(1, .082, .011, accent);
  // 左袖與手
  p.push(['sph', robe, [0, 2.17, -.36 * broad], [.13, .115, .14]], [sleeveGeo, robe, [.13, 1.36, -.53 * broad], [1, .95, .85], [.18, 0, .2]], [sleeveGeo, inner, [.13, 1.33, -.535 * broad], [.74, .9, .62], [.18, 0, .2]], ['tor', trim, [.12, 1.39, -.525 * broad], [.36, .3, .5], [Math.PI / 2 + .18, .2, 0]], ...hand(skin, .14, 1.31, -.56 * broad, 0));
  // 頸、頭、耳
  p.push(['cyl', skin, [0, 2.4, 0], [.075, .22, .075]], [headGeo, skin, HEAD], ...[-1, 1].flatMap(s => [['sph', skin, [.005, 2.665, s * .18], [.028, .046, .014]], ['gem', jade, [.012, 2.595, s * .188], [.01, .03, .01], [0, 0, 0], .8]])); p.push(...hairParts(style, hair, shine)); return p;
}
export { HEAD };
