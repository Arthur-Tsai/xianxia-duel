// 地圖資料與尋路。x：左(青嵐) → 右(赤燼)，z：北(負) → 南(正)
export const HW = 100, HH = 58;

const leftLanes = [
  [[-82, -8], [-72, -28], [-62, -42], [-30, -48], [0, -45]],
  [[-82, 0], [-45, 6], [0, 0]],
  [[-82, 8], [-72, 28], [-62, 42], [-30, 48], [0, 45]],
];
export const LANES = leftLanes.map(l => [...l, ...l.slice(0, -1).reverse().map(([x, z]) => [-x, z])]);
export const LANE_NAMES = ['北路', '中路', '南路'];

const northWalls = [
  [-57, -32, -48, -35, 2.2], [-38, -38, -22, -39, 2.2], [-60, -12, -50, -10, 2.2],
  [-40, -9, -26, -8, 2.2], [-64, -24, -62, -18, 2], [-44, -22, -36, -26, 2.2],
  [-24, -20, -20, -28, 2], [-14, -10, -13, -14, 2], [-12, -34, -14, -30, 2],
];
const south = z => -0.95 * z + 4;
const left = [...northWalls, ...northWalls.map(([a, b, c, d, r]) => [a, south(b), c, south(d), r])];
export const WALLS = [...left, ...left.map(([a, b, c, d, r]) => [-a, b, -c, d, r])];

const lb = [[-18, -43, 2.6], [-46, -40, 2.4], [-18, -4, 2.4], [-26, -24, 2.2], [-9, -20, 2.6], [-18, 50, 2.6], [-46, 40, 2.4], [-18, 9, 2.4], [-26, 27, 2.2], [-10, 30, 2.6]];
export const BUSHES = [...lb, ...lb.map(([x, z, r]) => [-x, z, r])];

const camps = [[-52, -24, 'fox'], [-31, -17, 'deer'], [-30, -31, 'boar'], [-52, south(-24), 'boar'], [-31, south(-17), 'toad'], [-30, south(-31), 'fox'], [-20, -12, 'wisp'], [-20, 17, 'wisp'], [-44, -16, 'golem'], [-43, 18, 'golem']];
export const CAMPS = [...camps.map(([x, z, k]) => ({ x, z, kind: k, side: 0 })), ...camps.map(([x, z, k]) => ({ x: -x, z, kind: k, side: 1 }))];
// 靈物：走過即可拾取，過一陣子重生
const picks = [[-36, 4, 'herb'], [-66, -12, 'herb'], [-10, -10, 'orb'], [-10, 12, 'orb'], [-44, -34, 'ore'], [-44, 34, 'ore']];
export const PICKUPS = [...picks.map(([x, z, kind]) => ({ x, z, kind })), ...picks.map(([x, z, kind]) => ({ x: -x, z, kind })), { x: 0, z: -37, kind: 'orb' }, { x: 0, z: 37, kind: 'orb' }];
export const BEAST = { x: 0, z: 22 };
export const BELL = { x: 0, z: -22, r: 4.5 };

const tl = [
  { x: -30, z: -43.6, lane: 0, tier: 1 }, { x: -66.5, z: -29, lane: 0, tier: 2 },
  { x: -32, z: -0.6, lane: 1, tier: 1 }, { x: -62, z: -1.8, lane: 1, tier: 2 },
  { x: -30, z: 52.6, lane: 2, tier: 1 }, { x: -66.5, z: 29, lane: 2, tier: 2 },
];
export const TOWERS = [...tl.map(t => ({ ...t, team: 0 })), ...tl.map(t => ({ ...t, x: -t.x, team: 1 }))];
export const CORES = [{ x: -87, z: 0, team: 0 }, { x: 87, z: 0, team: 1 }];
export const SPAWN = [{ x: -95, z: 0 }, { x: 95, z: 0 }];

export const dist = (a, b) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z); };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function closestOnSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? clamp(((px - ax) * dx + (pz - az) * dz) / l, 0, 1) : 0;
  return [ax + dx * t, az + dz * t, t];
}
// 某點在兵線上的前進距離（從青嵐基地起算）
const laneLen = LANES.map(l => { const c = [0]; for (let i = 1; i < l.length; i++) c.push(c[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1])); return c; });
export const laneTotal = i => laneLen[i].at(-1);
export function laneProgress(i, x, z) {
  const l = LANES[i]; let best = 1e9, out = 0;
  for (let k = 1; k < l.length; k++) {
    const [cx, cz, t] = closestOnSeg(x, z, ...l[k - 1], ...l[k]); const d = Math.hypot(cx - x, cz - z);
    if (d < best) { best = d; out = laneLen[i][k - 1] + t * (laneLen[i][k] - laneLen[i][k - 1]); }
  }
  return out;
}
export function lanePoint(i, s) {
  const l = LANES[i], c = laneLen[i]; s = clamp(s, 0, c.at(-1));
  for (let k = 1; k < l.length; k++) if (s <= c[k]) { const t = (s - c[k - 1]) / (c[k] - c[k - 1]); return { x: l[k - 1][0] + (l[k][0] - l[k - 1][0]) * t, z: l[k - 1][1] + (l[k][1] - l[k - 1][1]) * t }; }
  return { x: l.at(-1)[0], z: l.at(-1)[1] };
}

const GW = HW * 2, GH = HH * 2;
let terrain = null; // 地形固定不變，所有對戰共用
export class Nav {
  constructor() {
    this.b = new Uint8Array(GW * GH); this.g = new Float32Array(GW * GH); this.from = new Int32Array(GW * GH); this.blocks = [];
    if (!terrain) { terrain = { wall: new Uint8Array(GW * GH), near: new Uint8Array(GW * GH) }; for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = i - HW + .5, z = j - HH + .5; terrain.wall[j * GW + i] = this.solid(x, z, .9) ? 1 : 0; terrain.near[j * GW + i] = this.solid(x, z, 1.7) ? 1 : 0; } }
    this.wall = terrain.wall; this.near = terrain.near; this.rebuild([]);
  }
  rebuild(blocks) {
    this.blocks = blocks;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const k = j * GW + i; let v = this.wall[k]; if (!v) for (const o of blocks) if (Math.hypot(o.x - (i - HW + .5), o.z - (j - HH + .5)) < o.r + .9) { v = 1; break; } this.b[k] = v; }
  }
  solid(x, z, pad) {
    if (Math.abs(x) > HW - 1 - pad || Math.abs(z) > HH - 1 - pad) return true;
    for (const w of WALLS) { const [cx, cz] = closestOnSeg(x, z, w[0], w[1], w[2], w[3]); if (Math.hypot(cx - x, cz - z) < w[4] + pad) return true; }
    for (const o of this.blocks) if (Math.hypot(o.x - x, o.z - z) < o.r + pad) return true;
    return false;
  }
  cell(x, z) { return clamp(Math.floor(z + HH), 0, GH - 1) * GW + clamp(Math.floor(x + HW), 0, GW - 1); }
  blocked(x, z) { return this.b[this.cell(x, z)] === 1; }
  free(x, z) {
    x = clamp(x, -HW + 2, HW - 2); z = clamp(z, -HH + 2, HH - 2);
    if (!this.blocked(x, z)) return { x, z };
    for (let r = 1; r < 16; r++) for (let a = 0; a < 16; a++) {
      const nx = x + Math.cos(a * Math.PI / 8) * r, nz = z + Math.sin(a * Math.PI / 8) * r;
      if (Math.abs(nx) < HW - 2 && Math.abs(nz) < HH - 2 && !this.blocked(nx, nz)) return { x: nx, z: nz };
    }
    return { x, z };
  }
  los(ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .45);
    for (let i = 1; i <= n; i++) if (this.blocked(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
    return true;
  }
  path(ax, az, bx, bz) {
    const e = this.free(bx, bz);
    if (this.los(ax, az, e.x, e.z)) return [e];
    const s = this.free(ax, az), S = this.cell(s.x, s.z), E = this.cell(e.x, e.z), { g, from, b } = this;
    g.fill(Infinity); g[S] = 0; from[S] = -1;
    const ex = E % GW, ey = (E / GW) | 0, heap = [[0, S]];
    const h = c => { const dx = Math.abs(c % GW - ex), dy = Math.abs(((c / GW) | 0) - ey); return Math.max(dx, dy) + .414 * Math.min(dx, dy); };
    const push = n => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (a + 1 < heap.length && heap[a + 1][0] < heap[m][0]) m = a + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    while (heap.length) {
      const [f, c] = pop(); if (c === E) break;
      if (f > g[c] + h(c) + .01) continue;
      const cx = c % GW, cy = (c / GW) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue; const n = ny * GW + nx;
        if (b[n] || (dx && dy && (b[cy * GW + nx] || b[ny * GW + cx]))) continue;
        const ng = g[c] + (dx && dy ? 1.414 : 1);
        if (ng < g[n] - .001) { g[n] = ng; from[n] = c; push([ng + h(n), n]); }
      }
    }
    if (g[E] === Infinity) return [];
    const pts = [e]; for (let c = from[E]; c >= 0 && c !== S; c = from[c]) pts.push({ x: c % GW - HW + .5, z: ((c / GW) | 0) - HH + .5 });
    pts.reverse();
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.los(cx, cz, pts[j].x, pts[j].z)) j--; out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1; }
    return out;
  }
}
export const bushAt = (x, z) => BUSHES.findIndex(b => Math.hypot(b[0] - x, b[1] - z) < b[2] + .4);
