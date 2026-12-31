import * as THREE from 'three';
import { WALLS, BUSHES, LANES, CAMPS, BEAST, BELL, SPAWN, TOWERS, HW, HH, clamp } from './map.js';
import { S } from './screen.js';
import { heroModel, simpleGeo, bellGeo, pineGeo, plumGeo, rockGeo, reedGeo, mat } from './models.js';

const RND = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
const basic = (c, o = 1, x = {}) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, ...x });
const flat = g => g.rotateX(-Math.PI / 2);
const GEO = { disc: flat(new THREE.CircleGeometry(1, 40)), ring: flat(new THREE.RingGeometry(.93, 1, 48)), thick: flat(new THREE.RingGeometry(.72, 1, 40)), plane: flat(new THREE.PlaneGeometry(1, 1)), sph: new THREE.IcosahedronGeometry(1, 1), gem: new THREE.OctahedronGeometry(1), dart: new THREE.ConeGeometry(.25, 1.4, 5).rotateZ(-Math.PI / 2), col: new THREE.CylinderGeometry(1, 1, 1, 16, 1, true) };

// 手繪感地面，也作為小地圖底圖
export function paintGround(w) {
  const h = w * HH / HW, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), k = w / (HW * 2), X = x => (x + HW) * k, Z = z => (z + HH) * k;
  g.fillStyle = '#6f8a6c'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 1500; i++) { g.globalAlpha = .09; g.fillStyle = ['#8fa67c', '#54705c', '#a5ad83', '#5f7d72'][i % 4]; g.beginPath(); g.ellipse(RND() * w, RND() * h, (1 + RND() * 5) * k, (.5 + RND() * 2) * k, RND() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.lineCap = g.lineJoin = 'round';
  const river = () => { g.beginPath(); for (let z = -HH; z <= HH; z += 2) g.lineTo(X(Math.sin(z * .09) * 2.2), Z(z)); };
  for (const [lw, col, a] of [[17, '#9a9b7b', .5], [14, '#47666c', .9], [11, '#2f4d58', .9], [6, '#263f4d', .6]]) { g.globalAlpha = a; g.lineWidth = lw * k; g.strokeStyle = col; river(); g.stroke(); }
  g.globalAlpha = .9; g.fillStyle = '#263f4d'; g.beginPath(); g.arc(X(BEAST.x), Z(BEAST.z), 9 * k, 0, 7); g.fill();
  const path = p => { g.beginPath(); g.moveTo(X(p[0][0]), Z(p[0][1])); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(X(p[i][0]), Z(p[i][1]), X((p[i][0] + p[i + 1][0]) / 2), Z((p[i][1] + p[i + 1][1]) / 2)); g.lineTo(X(p.at(-1)[0]), Z(p.at(-1)[1])); };
  for (const [lw, col, a] of [[8.6, '#7a7a5e', .55], [7.2, '#b9ab86', 1], [5, '#c9bd98', .8]]) for (const l of LANES) { g.globalAlpha = a; g.lineWidth = lw * k; g.strokeStyle = col; path(l); g.stroke(); }
  g.globalAlpha = .22; g.fillStyle = '#7d7258'; for (const l of LANES) for (let i = 1; i < l.length; i++) for (let t = 0; t < 1; t += .025) { const x = l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, z = l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t; g.fillRect(X(x + (RND() - .5) * 6), Z(z + (RND() - .5) * 6), (.4 + RND()) * k, .5 * k); }
  for (const c of CAMPS) { g.globalAlpha = .5; g.fillStyle = '#9a946f'; g.beginPath(); g.ellipse(X(c.x), Z(c.z), 4.6 * k, 4 * k, 0, 0, 7); g.fill(); }
  for (const [x, col, edge] of [[-88, '#a9b8ab', '#3fa893'], [88, '#bfab9c', '#cf5238']]) { g.globalAlpha = 1; g.fillStyle = col; g.beginPath(); g.arc(X(x), Z(0), 15 * k, 0, 7); g.fill(); g.lineWidth = .5 * k; g.strokeStyle = edge; for (const r of [15, 11, 6]) { g.beginPath(); g.arc(X(x), Z(0), r * k, 0, 7); g.stroke(); } }
  g.globalAlpha = .8; g.lineWidth = .4 * k; g.strokeStyle = '#d9b45c'; g.beginPath(); g.arc(X(BELL.x), Z(BELL.z), BELL.r * k, 0, 7); g.stroke(); g.globalAlpha = 1; return c;
}

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.cam = new THREE.PerspectiveCamera(38, 1, 1, 400); this.zoom = 1; this.focus = new THREE.Vector3(-90, 0, 0); this.shake = 0; this.time = 0; this.quality(1); this.buildMenu(); this.resize();
  }
  quality(q) { this.q = q; this.r.setPixelRatio(q ? Math.min(devicePixelRatio, S.touch ? 1.6 : 1.75) : S.touch ? 1 : .8); this.r.shadowMap.autoUpdate = !!q; if (this.sun) this.sun.castShadow = !!q; }
  resize() { const w = S.w, h = S.h; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  lights(s, sh) { s.add(new THREE.HemisphereLight(0xe8f2ff, 0x6b6a4c, 1.7)); const d = new THREE.DirectionalLight(0xffe7c0, 2.3); d.position.set(-18, 40, 16); if (sh) { d.castShadow = true; d.shadow.mapSize.setScalar(S.touch ? 1024 : 2048); Object.assign(d.shadow.camera, { left: -42, right: 42, top: 36, bottom: -36, near: 5, far: 110 }); d.shadow.bias = -.0006; d.shadow.normalBias = .04; } s.add(d, d.target); return d; }
  // ---- 選角畫面 ----
  buildMenu() {
    const s = this.menu = new THREE.Scene(); s.background = new THREE.Color(0x1d2b30); s.fog = new THREE.Fog(0x1d2b30, 12, 38); this.lights(s, true);
    const f = new THREE.Mesh(simpleGeo('core', 0), mat); f.scale.set(.8, .4, .8); f.position.y = -.32; const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, .6, 48), new THREE.MeshLambertMaterial({ color: 0x9d9a8c })); base.position.y = -.3; base.receiveShadow = true; s.add(base);
    const fl = new THREE.Mesh(GEO.disc, new THREE.MeshLambertMaterial({ color: 0x2f4d50 })); fl.scale.setScalar(50); fl.position.y = -.6; fl.receiveShadow = true; s.add(fl);
    const pg = pineGeo(), pl = plumGeo(); for (let i = 0; i < 34; i++) { const m = new THREE.Mesh(i % 4 ? pg : pl, mat), a = -.2 - RND() * 2.8, r = 8 + RND() * 16; m.position.set(Math.cos(a) * r, -.6, Math.sin(a) * r); m.scale.setScalar(1.1 + RND()); s.add(m); }
  }
  showHero(id) { if (this.mh) this.menu.remove(this.mh); this.mh = heroModel(id); this.menu.add(this.mh); this.mhT = 0; }
  frameMenu(dt) {
    this.time += dt; this.mhT += dt; const m = this.mh, c = this.cam, wide = S.w > 640; if (m) { const k = Math.min(1, this.mhT * 4); m.scale.setScalar(.7 + .3 * k); m.rotation.y = -1.1 + Math.sin(this.time * .4) * .45; const { arm, back, body } = m.userData; body.position.y = Math.sin(this.time * 2) * .04; arm.rotation.z = Math.sin(this.time * 1.6) * .12 + (this.mhT < .7 ? Math.sin(this.mhT * 9) * 1.1 : 0); back.rotation.z = -.25 + Math.sin(this.time * 2.3) * .1; }
    c.position.set(wide ? 1.6 : 0, 2.3, 8.6); c.lookAt(wide ? 1.6 : 0, 1.55, 0); this.r.render(this.menu, c);
  }
  // ---- 對戰場景 ----
  start(sim) {
    this.sim = sim; const s = this.scene = new THREE.Scene(); s.background = new THREE.Color(0x9fb3ae); s.fog = new THREE.Fog(0x9fb3ae, 62, 125); this.sun = this.lights(s, !!this.q); this.ents = new Map(); this.pm = new Map(); this.zm = new Map(); this.parts = [];
    const tex = new THREE.CanvasTexture(paintGround(2048)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HH * 2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex })); gr.receiveShadow = true; const out = new THREE.Mesh(GEO.plane, new THREE.MeshLambertMaterial({ color: 0x64806a })); out.scale.set(420, 1, 320); out.position.y = -.12; s.add(gr, out);
    this.props(s); this.water(s);
    this.bell = new THREE.Mesh(bellGeo(), mat); this.bell.position.set(BELL.x, 0, BELL.z); this.bell.castShadow = true; this.bellR = new THREE.Mesh(GEO.ring, basic(0xffd36b, .8)); this.bellF = new THREE.Mesh(GEO.disc, basic(0xffd36b, .25)); for (const m of [this.bellR, this.bellF]) { m.position.set(BELL.x, .12, BELL.z); m.scale.setScalar(BELL.r); } s.add(this.bell, this.bellR, this.bellF);
    this.fogC = document.createElement('canvas'); this.fogC.width = 200; this.fogC.height = 116; this.fogT = new THREE.CanvasTexture(this.fogC); const fm = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HH * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.fogT, transparent: true, depthWrite: false })); fm.position.y = .06; fm.renderOrder = 1; s.add(fm);
    this.range = new THREE.Mesh(GEO.ring, basic(0xdff5ee, .55)); this.aimC = new THREE.Mesh(GEO.disc, basic(0x9be8d5, .3)); this.aimL = new THREE.Mesh(GEO.plane, basic(0x9be8d5, .32)); this.clickM = new THREE.Mesh(GEO.thick, basic(0x9be8d5, 0)); this.sel = new THREE.Mesh(GEO.ring, basic(0xff6a4a, .9)); for (const m of [this.range, this.aimC, this.aimL, this.clickM, this.sel]) { m.position.y = .16; m.renderOrder = 3; m.visible = false; s.add(m); }
    const n = 700; this.pp = { n, i: 0, pos: new Float32Array(n * 3), col: new Float32Array(n * 3), v: new Float32Array(n * 3), life: new Float32Array(n) }; const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.pp.pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(this.pp.col, 3)); this.pp.pos.fill(-99); this.pp.geo = pg; const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: .32, vertexColors: true, transparent: true, opacity: .9, depthWrite: false })); pts.frustumCulled = false; s.add(pts);
    this.fogTick = 0; const p = sim.player; if (p) this.focus.set(p.x, 0, p.z);
  }
  inst(s, geo, list) { const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach(([x, z, k, y = 0], i) => { o.position.set(x, y, z); o.scale.setScalar(k); o.rotation.y = RND() * 6.28; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; s.add(m); return m; }
  props(s) {
    const rocks = [], pines = [], plums = [], reeds = [];
    for (const [a, b, c, d, r] of WALLS) { const l = Math.hypot(c - a, d - b), n = Math.max(2, Math.round(l / 1.8)); for (let i = 0; i <= n; i++) { const t = i / n, x = a + (c - a) * t, z = b + (d - b) * t; rocks.push([x + (RND() - .5) * .8, z + (RND() - .5) * .8, r * (.72 + RND() * .3)]); if (RND() < .75) (RND() < .22 ? plums : pines).push([x + (RND() - .5) * r, z + (RND() - .5) * r, .8 + RND() * .45, .6]); } }
    for (let x = -HW - 14; x < HW + 14; x += 2.6) for (const sg of [-1, 1]) for (let k = 0; k < 3; k++) { const z = sg * (HH + .8 + k * 3.4 + RND() * 2); (k === 0 && RND() < .35 ? rocks : RND() < .12 ? plums : pines).push([x + RND() * 2, z, sg > 0 ? .8 + RND() * .4 : 1.1 + RND() * .8]); }
    for (let z = -HH; z < HH; z += 2.6) for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) pines.push([sg * (HW + 1 + k * 3.2 + RND() * 2), z, 1.1 + RND() * .7]);
    for (const [x, z, r] of BUSHES) for (let i = 0; i < r * 9; i++) { const a = RND() * 6.28, q = Math.sqrt(RND()) * r; reeds.push([x + Math.cos(a) * q, z + Math.sin(a) * q, .75 + RND() * .4]); }
    this.inst(s, rockGeo(), rocks); this.inst(s, pineGeo(), pines); this.inst(s, plumGeo(), plums); this.inst(s, reedGeo(), reeds);
  }
  water(s) {
    const v = [], uv = [], ix = []; let i = 0; for (let z = -HH; z <= HH; z += 2, i++) { const x = Math.sin(z * .09) * 2.2, w = 5.8 + (Math.abs(z - BEAST.z) < 8 ? 2.5 * Math.cos((z - BEAST.z) / 8 * 1.57) : 0); v.push(x - w, .03, z, x + w, .03, z); uv.push(0, z / 12, 1, z / 12); if (i) { const a = i * 2; ix.push(a - 2, a, a - 1, a - 1, a, a + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.strokeStyle = '#cfe9e6'; q.lineCap = 'round'; for (let k = 0; k < 26; k++) { q.globalAlpha = .1 + RND() * .3; q.lineWidth = 1 + RND() * 2; const x = 18 + RND() * 80, y = 8 + RND() * 110; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + 8, y - 4, x + 14 + RND() * 14, y); q.stroke(); }
    this.wt = new THREE.CanvasTexture(c); this.wt.wrapS = this.wt.wrapT = THREE.RepeatWrapping; const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.wt, transparent: true, depthWrite: false })); s.add(m);
  }
  ent(u) {
    let e = this.ents.get(u.id); if (e) return e; const g = u.type === 'hero' ? heroModel(u.hid) : new THREE.Group(); e = { g, u, walk: 0, atk: 0, atkD: 1, cast: 0, dead: 0, ang: u.ang, seen: false };
    if (u.type !== 'hero') { const m = new THREE.Mesh(simpleGeo(u.kind || u.type, u.team), mat); m.castShadow = true; m.receiveShadow = u.type === 'tower'; g.add(m); e.m = m; if (u.emp) m.scale.setScalar(1.18); }
    else { const c = u.isPlayer ? 0xffd86b : u.team ? 0xff6547 : 0x5fe0c4; const r = new THREE.Mesh(GEO.thick, basic(c, .75)); r.position.y = .1; r.scale.setScalar(1.05); r.renderOrder = 2; g.add(r); g.scale.setScalar(u.hid === 'pan' ? 1.2 : 1.12); const st = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(GEO.gem, basic(0xffe27a, 1)); b.scale.setScalar(.16); b.position.set(Math.cos(i * 2.1) * .6, 0, Math.sin(i * 2.1) * .6); st.add(b); } st.position.y = 3.2; const sh = new THREE.Mesh(GEO.sph, basic(0xbfe9ff, .2)); sh.position.y = 1.4; sh.scale.set(1.35, 1.7, 1.35); const rc = new THREE.Mesh(GEO.col, basic(0x9df0dc, .3)); rc.scale.set(1.4, 5, 1.4); rc.position.y = 2.5; g.add(st, sh, rc); Object.assign(e, { st, sh, rc }); }
    this.scene.add(g); this.ents.set(u.id, e); return e;
  }
  add(m, life, up) { m.renderOrder = 4; this.scene.add(m); this.parts.push({ m, t: 0, life, up }); return m; }
  burst(x, y, z, c, n, sp = 5) { if (!this.q) n = n >> 1; const p = this.pp, k = new THREE.Color(c); for (let j = 0; j < n; j++) { const i = p.i = (p.i + 1) % p.n, a = Math.random() * 6.28, s = sp * (.3 + Math.random() * .7); p.pos.set([x, y, z], i * 3); p.v.set([Math.cos(a) * s, 2 + Math.random() * 4, Math.sin(a) * s], i * 3); p.life[i] = .4 + Math.random() * .5; k.toArray(p.col, i * 3); } }
  fxEvent(e) {
    const { kind, x, z, c } = e, at = (m, y = .2) => { m.position.set(x, y, z); return m; }, V = m => m.material;
    if (kind === 'ring') this.add(at(new THREE.Mesh(GEO.ring, basic(c, .9))), .55, (m, k) => { m.scale.setScalar(e.r * (.2 + .8 * k)); V(m).opacity = .9 * (1 - k); });
    else if (kind === 'burst') { this.add(at(new THREE.Mesh(GEO.thick, basic(c, .8))), .4, (m, k) => { m.scale.setScalar(e.r * (.35 + .65 * Math.sqrt(k))); V(m).opacity = .8 * (1 - k); }); this.add(at(new THREE.Mesh(GEO.disc, basic(c, .4)), .15), .3, (m, k) => { m.scale.setScalar(e.r); V(m).opacity = .4 * (1 - k); }); this.burst(x, .6, z, c, 8 + e.r * 3, e.r * 1.4); }
    else if (kind === 'slash') { const g = flat(new THREE.RingGeometry(.45, 1, 24, 1, e.full ? 0 : -1, e.full ? 6.28 : 2)); const m = at(new THREE.Mesh(g, basic(c, .9)), .9); m.rotation.y = -e.a; this.add(m, .28, (q, k) => { q.scale.setScalar(e.r * (.6 + .4 * k)); q.rotation.y = -e.a + (.5 - k) * .9; V(q).opacity = .9 * (1 - k); if (k >= 1) g.dispose(); }); }
    else if (kind === 'beam') { const m = new THREE.Mesh(GEO.plane, basic(c, .95)); m.position.set(x + Math.cos(e.a) * e.len / 2, .3, z + Math.sin(e.a) * e.len / 2); m.rotation.y = -e.a; this.add(m, .55, (q, k) => { q.scale.set(e.len, 1, e.w * (1 - k * k)); V(q).opacity = .95 * (1 - k); }); for (let i = 0; i < 8; i++) this.burst(x + Math.cos(e.a) * e.len * i / 8, .5, z + Math.sin(e.a) * e.len * i / 8, 0x3a4c58, 5, 3); this.shake = .25; }
    else if (kind === 'bolt' || kind === 'thunder') { const a = kind === 'bolt' ? [x, 1.5, z] : [x + 1, 16, z], b = kind === 'bolt' ? [e.x2, 1.2, e.z2] : [x, 0, z], n = 7, v = []; for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 1 : 0; v.push(new THREE.Vector3(...a.map((p, q) => p + (b[q] - p) * t + (Math.random() - .5) * j))); } const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v, false, 'catmullrom', 0), 14, kind === 'bolt' ? .09 : .2, 4); this.add(new THREE.Mesh(g, basic(c, 1)), .28, (m, k) => { V(m).opacity = 1 - k; if (k >= 1) g.dispose(); }); if (kind === 'thunder') this.fxEvent({ kind: 'burst', x, z, r: e.r || 2.6, c }); }
    else if (kind === 'heal') this.burst(e.u.x, 1, e.u.z, 0xa6ea8a, 8, 1.5);
  }
  event(e) {
    const E = u => u && this.ents.get(u.id);
    if (e.t === 'fx') this.fxEvent(e); else if (e.t === 'attack') { const q = E(e.u); if (q) { q.atk = 1; q.atkD = Math.max(.12, e.dur) + .22; } } else if (e.t === 'cast') { const q = E(e.u); if (q) q.cast = 1; }
    else if (e.t === 'level' && e.u.vis[0]) { this.fxEvent({ kind: 'ring', x: e.u.x, z: e.u.z, r: 3, c: 0xffe08a }); this.burst(e.u.x, 1, e.u.z, 0xffe08a, 14, 2); }
    else if (e.t === 'death') { const u = e.u; if (!u.vis[0]) return; if (u.type === 'minion') this.burst(u.x, .8, u.z, u.team ? 0xe07a5e : 0x7fd6c2, 7, 3); else if (u.type === 'tower' || u.type === 'core') { this.burst(u.x, 3, u.z, 0xcfc8b4, 70, 9); this.fxEvent({ kind: 'burst', x: u.x, z: u.z, r: 7, c: 0xe8dcb8 }); this.shake = .7; } else this.burst(u.x, 1, u.z, 0x39424c, 24, 4); }
  }
  project(x, y, z) { const v = this._v ||= new THREE.Vector3(); v.set(x, y, z).project(this.cam); return [(v.x + 1) / 2 * S.w, (1 - v.y) / 2 * S.h, v.z < 1]; }
  pick(mx, my) { const r = this._r ||= new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2(mx / S.w * 2 - 1, 1 - my / S.h * 2), this.cam); const o = r.ray.origin, d = r.ray.direction, t = -o.y / d.y; return { x: o.x + d.x * t, z: o.z + d.z * t }; }
  aim(u, i, p) {
    const on = i != null && i >= 0 && u.alive; this.range.visible = on; this.aimC.visible = this.aimL.visible = false; if (!on) return; const s = u.def.skills[i], { x, z } = this.ents.get(u.id)?.g.position || u, a = Math.atan2(p.z - z, p.x - x); this.range.position.set(x, .16, z);
    this.range.scale.setScalar(Math.min(s.aim === 'self' ? s.r || s.range || 5 : s.range, 60)); if (s.aim === 'dir') { this.aimL.visible = true; const w = s.n === '一筆斷江' ? 3 : 2; this.aimL.scale.set(s.range, 1, w); this.aimL.position.set(x + Math.cos(a) * s.range / 2, .17, z + Math.sin(a) * s.range / 2); this.aimL.rotation.y = -a; } else if (s.aim !== 'self') { const d = Math.min(s.range, Math.hypot(p.x - x, p.z - z)); this.aimC.visible = true; this.aimC.position.set(x + Math.cos(a) * d, .17, z + Math.sin(a) * d); this.aimC.scale.setScalar(s.aim === 'unit' ? 1.5 : s.r || 3.2); }
  }
  clickAt(x, z, c) { this.clickM.position.set(x, .18, z); this.clickM.material.color.set(c); this.clickT = 1; }
  frame(al, dt, camTarget, hover) {
    const s = this.sim, L = (a, b) => a + (b - a) * al; this.time += dt; const T = this.time;
    for (const u of s.units) {
      const e = this.ent(u), g = e.g, x = L(u.px, u.x), z = L(u.pz, u.z), building = u.type === 'tower' || u.type === 'core'; e.live = this.frameN = this.frameN || 0;
      const vis = u.vis[0] || s.winner >= 0; if (building) { g.position.set(u.x, 0, u.z); if (!u.alive && !e.ruin) { e.ruin = 1; e.m.geometry = simpleGeo('ruin', u.team); if (u.type === 'core') e.m.scale.setScalar(2); } continue; }
      if (!u.alive) { e.dead += dt; g.visible = vis && e.dead < 1.4; g.rotation.z = Math.min(1.5, e.dead * 5); g.position.y = -Math.max(0, e.dead - .7) * 2; continue; } if (e.dead) { e.dead = 0; g.rotation.z = 0; g.position.y = 0; }
      g.visible = vis && !(u.buffs.some(b => b.untarget)); g.position.set(x, 0, z); let da = u.ang - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); e.ang += da * Math.min(1, dt * 16); g.rotation.y = -e.ang; const mv = Math.hypot(u.x - u.px, u.z - u.pz) > .02; e.walk += dt * (mv ? 11 : 0); e.atk = Math.max(0, e.atk - dt / e.atkD); e.cast = Math.max(0, e.cast - dt * 3); const sw = e.atk > 0 ? Math.sin((1 - e.atk) * Math.PI * 1.6) : 0;
      if (u.type === 'hero') { const { body, arm, back } = g.userData; body.position.y = mv ? Math.abs(Math.sin(e.walk)) * .16 : Math.sin(T * 2.2 + u.id) * .03; body.rotation.z = mv ? -.1 : 0; body.rotation.x = mv ? Math.sin(e.walk) * .06 : 0; if (u.st.range > 5) { arm.rotation.z = sw * .5 + e.cast * .9; arm.rotation.y = 0; } else { arm.rotation.y = sw * 1.7 - .3; arm.rotation.z = .35 - Math.abs(sw) * .5 + e.cast * 1; } back.rotation.z = (mv ? -.75 : -.2) + Math.sin(T * 5 + u.id) * .1; if (u.dash) body.rotation.z = -.4; const sn = u.buffs.some(b => b.stun); e.st.visible = sn; e.st.rotation.y = T * 5; const sh = s.shieldOf(u) > 0; e.sh.visible = sh; e.rc.visible = u.recall > 0; e.rc.material.opacity = .2 + Math.sin(T * 6) * .1; const inB = u.bush >= 0 && u.team === 0; if (e.inB !== inB) { e.inB = inB; body.traverse(m => { if (m.isMesh) m.material = inB ? (this.ghost ||= Object.assign(mat.clone(), { transparent: true, opacity: .5 })) : mat; }); } }
      else { e.m.position.y = mv ? Math.abs(Math.sin(e.walk)) * .14 : Math.sin(T * 2 + u.id) * .04; e.m.rotation.z = -sw * .3; }
    }
    if ((this.clean = (this.clean || 0) + dt) > .5) { this.clean = 0; const ids = new Set(s.units.map(u => u.id)); for (const [id, e] of this.ents) if (!ids.has(id)) { this.scene.remove(e.g); this.ents.delete(id); } }
    for (const [id, e] of this.ents) if (!e.u.alive && e.u.type !== 'hero' && e.u.type !== 'tower' && e.u.type !== 'core') { this.scene.remove(e.g); this.ents.delete(id); }
    // 投射物與範圍
    const pi = new Set(); for (const p of s.projs) { pi.add(p.id); let m = this.pm.get(p.id); if (!m) { const big = p.r || .3; m = new THREE.Mesh(p.kind === 'orb' || p.kind === 'fire' ? GEO.sph : p.kind === 'vine' || p.kind === 'frostwave' ? GEO.gem : GEO.dart, basic(p.c, .95)); m.scale.setScalar(p.kind === 'orb' ? .45 : p.kind === 'fire' ? .7 : p.kind === 'shot' ? .6 : p.kind === 'frostwave' ? 1.3 : p.kind === 'flock' ? 1.8 : Math.max(.7, big)); this.scene.add(m); this.pm.set(p.id, m); } m.position.set(L(p.px, p.x), p.y || 1.3, L(p.pz, p.z)); m.rotation.y = -p.a; if (p.kind === 'vine' || p.kind === 'paper') m.rotation.x = T * 14; if (p.kind !== 'shot' && Math.random() < dt * 40) this.burst(m.position.x, m.position.y, m.position.z, p.c, 1, .8); m.visible = p.team === 0 || this.lit(p.x, p.z); }
    for (const [id, m] of this.pm) if (!pi.has(id)) { this.scene.remove(m); m.material.dispose(); this.pm.delete(id); }
    const zi = new Set(); for (const z of s.zones) { zi.add(z.id); let m = this.zm.get(z.id); if (!m) { m = new THREE.Group(); const line = z.shape === 'line', bad = z.team === 1 && !z.ally, col = z.ally ? z.c : bad ? 0xff5a3c : z.c, a = new THREE.Mesh(line ? GEO.plane : GEO.disc, basic(col, .2)), b = new THREE.Mesh(line ? GEO.plane : GEO.disc, basic(col, .25)); m.add(a, b); if (!line) { const r = new THREE.Mesh(GEO.ring, basic(col, .85)); r.scale.setScalar(z.r); m.add(r); a.scale.setScalar(z.r); if (z.kind === 'candles') for (let i = 0; i < 8; i++) { const q = new THREE.Mesh(GEO.gem, basic(0xffc25a, .95)); q.scale.set(.18, .5, .18); q.position.set(Math.cos(i * .785) * z.r, .6, Math.sin(i * .785) * z.r); m.add(q); } } else { a.scale.set(z.len, 1, z.w); a.position.x = z.len / 2; m.rotation.y = -z.a; } m.userData = { b, line }; m.children.forEach(q => (q.renderOrder = 2)); this.scene.add(m); this.zm.set(z.id, m); }
      const f = z.follow && this.ents.get(z.follow.id)?.g.position; m.position.set(f ? f.x : z.x, .14, f ? f.z : z.z); const k = clamp(z.t / (z.max || .1), 0, 1), { b, line } = m.userData; if (line) { b.scale.set(z.len * k, 1, z.w); b.position.x = z.len * k / 2; } else b.scale.setScalar(z.r * k + .01); m.visible = z.team === 0 || this.lit(z.x, z.z); if (z.dur && z.t > z.delay && Math.random() < dt * 30) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * z.r; if (z.kind === 'storm' && Math.random() < .3) this.fxEvent({ kind: 'bolt', x: m.position.x + Math.cos(a) * q, z: m.position.z + Math.sin(a) * q, x2: m.position.x, z2: m.position.z, c: 0xf2e27a }); this.burst(m.position.x + Math.cos(a) * q, .4, m.position.z + Math.sin(a) * q, z.c, 2, 1); } }
    for (const [id, m] of this.zm) if (!zi.has(id)) { this.scene.remove(m); m.children.forEach(q => q.material.dispose()); this.zm.delete(id); }
    for (const p of this.parts) { p.t += dt; const k = Math.min(1, p.t / p.life); p.up(p.m, k); if (k >= 1) { this.scene.remove(p.m); p.m.material.dispose(); p.dead = 1; } } this.parts = this.parts.filter(p => !p.dead);
    const P = this.pp; for (let i = 0; i < P.n; i++) if (P.life[i] > 0) { P.life[i] -= dt; P.v[i * 3 + 1] -= 11 * dt; for (let j = 0; j < 3; j++) P.pos[i * 3 + j] += P.v[i * 3 + j] * dt; if (P.life[i] <= 0) P.pos[i * 3 + 1] = -99; } P.geo.attributes.position.needsUpdate = P.geo.attributes.color.needsUpdate = true;
    this.clickT = Math.max(0, (this.clickT || 0) - dt * 2.8); this.clickM.visible = this.clickT > 0; this.clickM.scale.setScalar(.3 + this.clickT * .9); this.clickM.material.opacity = this.clickT; this.sel.visible = !!hover; if (hover) { this.sel.position.set(hover.x, .16, hover.z); this.sel.scale.setScalar(hover.r + .5); }
    this.wt.offset.y -= dt * .05; const b = s.bell; this.bellR.visible = this.bellF.visible = b.ready; this.bellF.scale.setScalar(Math.max(.01, BELL.r * b.prog)); this.bellF.material.color.set(b.team === 1 ? 0xff6547 : 0x5fe0c4); this.bellR.material.opacity = .5 + Math.sin(T * 3) * .3;
    if ((this.fogTick -= dt) <= 0) { this.fogTick = .12; this.drawFog(); }
    // 鏡頭
    this.focus.x += (camTarget.x - this.focus.x) * Math.min(1, dt * 12); this.focus.z += (camTarget.z - this.focus.z) * Math.min(1, dt * 12); this.shake = Math.max(0, this.shake - dt); const q = this.shake * .7, f = this.focus, h = 31 * this.zoom, jx = (Math.random() - .5) * q, jz = (Math.random() - .5) * q; this.cam.position.set(f.x + jx, h, f.z + h * .68 + jz); this.cam.lookAt(f.x + jx, 0, f.z - 1 + jz); this.sun.position.set(f.x - 18, 40, f.z + 14); this.sun.target.position.set(f.x, 0, f.z - 2); this.cam.updateMatrixWorld(); this.r.render(this.scene, this.cam);
  }
  lit(x, z) { return this.sim.units.some(u => u.team === 0 && u.alive && Math.hypot(u.x - x, u.z - z) < u.st.vision); }
  drawFog() { const g = this.fogC.getContext('2d'), s = this.sim; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 200, 116); if (s.winner < 0) { g.fillStyle = 'rgba(22,32,44,.5)'; g.fillRect(0, 0, 200, 116); g.globalCompositeOperation = 'destination-out'; for (const u of s.units) if (u.team === 0 && u.alive) { const x = u.x + HW, z = u.z + HH, r = u.st.vision, q = g.createRadialGradient(x, z, r * .7, x, z, r); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); } } this.fogT.needsUpdate = true; }
}
