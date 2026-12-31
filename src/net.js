// 聯機同步。房主端跑完整的 Sim，訪客端只送輸入並播放快照。
// 送給訪客的內容一律左右鏡像、隊伍對調，所以訪客眼中自己也是左側的 0 隊，介面與畫面不必分兩套。
import { Sim, DT, TEAM_N } from './sim.js';
import { HEROES } from './heroes.js';
import { ITEMS } from './items.js';
import { CAMPS, BEAST, PICKUPS, SPAWN, bushAt, dist } from './map.js';

export const VERSION = 2;
const r2 = v => Math.round(v * 100) / 100, flipT = t => (t === 0 ? 1 : t === 1 ? 0 : t), flipA = a => Math.PI - a;
const mirrorOf = l => l.map(p => l.findIndex(q => q.x === -p.x + 0 && q.z === p.z)), CAMP_M = mirrorOf([...CAMPS, BEAST]), PICK_M = mirrorOf(PICKUPS);
const F = { alive: 1, untarget: 2, stun: 4, root: 8, dash: 16, lock: 32, wind: 64, angry: 128 };
const num = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// ---------- 房主 ----------
export class HostLink {
  constructor(sim, send) { this.sim = sim; this.send = send; this.me = sim.heroes.find(h => h.team === 1); this.known = new Set(); this.events = []; this.ack = 0; this.acc = 0; }
  sees(u) { return u.team === 1 || u.vis[1]; }
  // 在畫面端清空事件之前呼叫
  capture() {
    const g = this.me;
    for (const e of this.sim.events) {
      if (e.t === 'buy' || (e.t === 'gold' && e.u !== g) || ((e.t === 'hit' || e.t === 'heal') && e.src !== g && e.tgt !== g)) continue;
      if ((e.t === 'attack' || e.t === 'cast' || e.t === 'level' || e.t === 'death') && !this.sees(e.u)) continue;
      const o = {}; for (const k in e) { const v = e[k]; o[k] = v && typeof v === 'object' ? (v.id == null ? null : { $: v.id }) : k === 'team' || k === 'winner' ? flipT(v) : k === 'x' || k === 'x2' ? r2(-v) : k === 'a' ? r2(flipA(v)) : typeof v === 'number' ? r2(v) : v; }
      if (e.t === 'announce') o.text = e.text.replace(/霜霄宗|赤淵教/g, n => TEAM_N[1 - TEAM_N.indexOf(n)]);
      this.events.push(o);
    }
  }
  update(dt, busy) { this.acc += dt; if (this.acc < 1 / 16 || busy) return; this.acc = 0; this.send(this.snapshot()); }
  snapshot() {
    const s = this.sim, g = this.me, N = [], U = [];
    for (const u of s.units) {
      if (!this.sees(u)) { if (u.type === 'hero' && this.known.has(u.id)) U.push([u.id, 0, 0, 0, 0, 0, u.alive ? F.alive : 0, 0, 0]); if (u.type !== 'hero' || this.known.has(u.id)) continue; }
      if (!this.known.has(u.id)) { this.known.add(u.id); N.push({ id: u.id, type: u.type, kind: u.kind, name: u.name, team: flipT(u.team), lane: u.lane, tier: u.tier, r: u.r, big: u.big, emp: u.emp, hid: u.hid, base: u.type === 'hero' ? undefined : u.base, camp: u.camp && CAMP_M[u.camp.i] }); }
      let f = 0; if (u.alive) f |= F.alive; for (const b of u.buffs) for (const k of ['untarget', 'stun', 'root']) if (b[k]) f |= F[k]; if (u.dash) f |= F.dash; if (u.lock) f |= F.lock; if (u.wind > 0) f |= F.wind; if (u.type === 'monster' && u.target) f |= F.angry;
      U.push([u.id, r2(-u.x), r2(u.z), r2(flipA(u.ang)), Math.ceil(u.hp), Math.round(u.maxHp), f, Math.round(s.shieldOf(u)), this.sees(u) ? 1 : 0]);
    }
    const m = {
      t: 's', k: Math.round(s.time * 1000) / 1000, q: this.ack, u: U, w: flipT(s.winner), K: [s.kills[1], s.kills[0]], tb: [s.teamBuff[1], s.teamBuff[0]].map(r2), b: [+s.bell.ready, r2(s.bell.prog), flipT(s.bell.team)], pk: PICKUPS.map((_, i) => +s.picks[PICK_M[i]].ready),
      h: s.heroes.map(h => [h.id, h.level, h.k, h.d, h.a, h.cs, Math.round(h.dealt), h.items, r2(h.respawn || 0), r2(h.recall), Math.round(h.mp)]),
      me: { g: Math.floor(g.gold), xp: Math.floor(g.xp), cd: g.cds.map(r2), sc: g.sumCd.map(r2), b: g.buffs.map(b => ({ id: b.id, dur: r2(b.dur), mods: b.mods, shield: b.shield && Math.round(b.shield), slow: b.slow, stun: b.stun, root: b.root, untarget: b.untarget })), o: g.order && [g.order.type, g.order.target?.id] },
      p: s.projs.map(p => [p.id, p.kind, p.c, r2(-p.x), r2(p.z), r2(flipA(p.a || 0)), flipT(p.team), p.speed, p.y ? r2(p.y) : 0]),
      z: s.zones.map(z => [z.id, z.shape, z.kind, z.c, r2(-z.x), r2(z.z), z.r, z.a == null ? null : r2(flipA(z.a)), z.len, z.w, z.delay, z.dur, r2(z.t), z.max, flipT(z.team), +!!z.ally, z.follow?.id]),
    };
    if (N.length) m.n = N; if (this.events.length) { m.e = this.events; this.events = []; } return m;
  }
  // 訪客的輸入一律檢查過才套用
  input(m) {
    const s = this.sim, u = this.me; if (s.winner >= 0) return; const unit = id => { const t = s.units.find(x => x.id === id); return t && this.sees(t) ? t : null; };
    if (m.t === 'i') {
      this.ack = num(m.q); u.autoBuy = !!m.b; const [x, z] = Array.isArray(m.s) ? [-num(m.s[0]), num(m.s[1])] : [0, 0], l = Math.hypot(x, z);
      if (l > .01) { if (!u.stick) { u.order = null; u.path = null; } u.recall = 0; u.stick = { x: x / l, z: z / l }; } else u.stick = null;
      const t = m.a ? unit(m.a) : null; u.atkT = t; u.atkEnd = t && m.e != null ? s.time + Math.min(1, num(m.e)) : undefined; if (t || m.w) u.recall = 0; if (m.w) u.swingAt = s.time; return;
    }
    if (m.t !== 'c') return; const x = -num(m.x), z = num(m.z);
    if (m.c === 'order') { if (!m.o) s.command(u, null); else if (m.o === 'attack') { const t = unit(m.id); if (t) s.command(u, { type: 'attack', target: t }); } else if (m.o === 'move' || m.o === 'amove') s.command(u, { type: m.o, x: Math.max(-98, Math.min(98, x)), z: Math.max(-56, Math.min(56, z)) }); }
    else if (m.c === 'cast') { if ([0, 1, 2, 3].includes(m.i)) s.cast(u, m.i, x, z); } else if (m.c === 'flash') s.flash(u, x, z); else if (m.c === 'mend') s.mend(u); else if (m.c === 'recall') s.startRecall(u);
    else if (m.c === 'buy') { if (Object.hasOwn(ITEMS, m.id)) s.buy(u, m.id); } else if (m.c === 'sell') { if (u.items[m.i]) s.sell(u, m.i); }
  }
}

// ---------- 訪客 ----------
const LAG = .11; // 播放延遲：用來抵銷網路抖動
export class GuestSim extends Sim {
  constructor({ mine, foe, send }) {
    super({ blue: [mine], red: [foe], player: 0, mode: 'duel', humans: [0, 1], seed: 1 }); this.units = [...this.heroes]; this.ids = new Map(); this.send = send; this.latest = 0; this.seq = 0; this.hist = []; this.pred = 0; this.holdT = -1; this.orderT = -1; for (const h of this.heroes) h.s = [];
    this.rebuildNav();
  }
  receive(m) {
    if (m.t !== 's') return; const me = this.player, first = !this.latest; this.latest = m.k; if (first) this.time = m.k - LAG; this.kills = m.K; this.teamBuff = m.tb; Object.assign(this.bell, { ready: !!m.b[0], prog: m.b[1], team: m.b[2] }); m.pk.forEach((v, i) => (this.picks[i].ready = !!v));
    for (const d of m.n || []) {
      let u; if (d.type === 'hero') { u = this.heroes.find(h => h.team === d.team); u.id = d.id; } else { u = this.add({ ...d, x: 0, z: 0, hp: 1, s: [] }); u.id = d.id; if (d.camp != null) { u.camp = this.camps[d.camp]; u.camp.unit = u; } if (u.type === 'tower' || u.type === 'core') this.dirty = true; }
      this.ids.set(d.id, u); u.fresh = true;
    }
    for (const [id, lv, k, d, a, cs, dealt, items, resp, recall, mp] of m.h) { const h = this.ids.get(id); if (!h) continue; Object.assign(h, { level: lv, k, d, a, cs, dealt, items, respawn: resp, recall, mp }); }
    if (me.id) { const q = m.me; me.gold = q.g; me.xp = q.xp; if (this.time > this.holdT) { me.cds = q.cd; me.sumCd = q.sc; } if (this.time > this.orderT) { const t = q.o && this.ids.get(q.o[1]); me.order = !q.o ? null : q.o[0] === 'attack' ? (t ? { type: 'attack', target: t } : null) : me.order?.type === q.o[0] ? me.order : { type: q.o[0], x: me.x, z: me.z }; } }
    const seen = new Set();
    for (const [id, x, z, ang, hp, max, f, sh, vis] of m.u) {
      const u = this.ids.get(id); if (!u) continue; seen.add(id); const alive = !!(f & F.alive), was = u.alive; u.alive = alive; u.vis[0] = !!vis; if ((u.type === 'tower' || u.type === 'core') && was !== alive) this.dirty = true; if (!vis) { u.s = []; continue; }
      if (u === me) u.buffs = m.me.b; else { u.buffs = []; if (f & F.untarget) u.buffs.push({ untarget: 1 }); if (f & F.stun) u.buffs.push({ stun: 1 }); if (f & F.root) u.buffs.push({ root: 1 }); if (sh) u.buffs.push({ shield: sh }); }
      if (u.type === 'hero') this.recalc(u); u.hp = alive ? hp : 0; u.maxHp = max; if (u.type === 'hero' && u !== me) u.maxMp = Math.max(u.maxMp, u.mp); u.dash = f & F.dash ? {} : null; u.lock = f & F.lock ? 1 : 0; u.winding = !!(f & F.wind); if (u.type === 'monster') u.target = f & F.angry ? me : null;
      const l = u.s.at(-1); if (!l || !was || u.fresh || Math.hypot(l[1] - x, l[2] - z) > 5) { u.s = []; u.x = u.px = x; u.z = u.pz = z; u.ang = ang; u.fresh = false; if (u === me) this.hist = []; } u.s.push([m.k, x, z, ang]); if (u.s.length > 12) u.s.shift();
      if (u === me) this.correct(m.q, x, z);
    }
    for (const u of this.units) if (!seen.has(u.id) && u.type !== 'hero' && u.id) { u.vis[0] = false; u.lost ??= m.k; } else u.lost = undefined;
    const P = new Map(this.projs.map(p => [p.id, p])); this.projs = m.p.map(([id, kind, c, x, z, a, team, speed, y]) => { const p = P.get(id); if (!p) return { id, kind, c, x, z, px: x, pz: z, a, team, speed, y }; p.x += (x - p.x) * .5; p.z += (z - p.z) * .5; p.a = a; p.y = y; return p; });
    this.zones = m.z.map(([id, shape, kind, c, x, z, r, a, len, w, delay, dur, t, max, team, ally, f]) => ({ id, shape, kind, c, x, z, r, a, len, w, delay, dur, t, max, team, ally, follow: f ? { id: f } : null }));
    for (const e of m.e || []) { let ok = true; for (const k in e) if (e[k] && typeof e[k] === 'object') { const u = this.ids.get(e[k].$); if (!u && k !== 'src' && k !== 'by') ok = false; e[k] = u || { team: 2, type: 'none', vis: [false, false], buffs: [] }; } if (!ok) continue; if (e.t === 'death') { e.u.alive = false; e.u.hp = 0; } this.events.push(e); }
    if (this.dirty) { this.dirty = false; this.rebuildNav(); } this.winner = m.w;
    this.units = this.units.filter(u => { const keep = u.type === 'hero' || u.type === 'tower' || u.type === 'core' || (u.alive && !(m.k - u.lost > 1.5)); if (!keep) { this.ids.delete(u.id); if (u.camp?.unit === u) u.camp.unit = null; } return keep; });
  }
  // 預測位置與房主結果的差距，分幾次平滑修正
  correct(q, x, z) { const i = this.hist.findIndex(h => h[0] === q); if (i < 0) return; const h = this.hist[i], ex = x - h[1], ez = z - h[2], u = this.player; this.hist.splice(0, i); const k = Math.hypot(ex, ez) > 4 ? 1 : .22; for (const h of this.hist) { h[1] += ex * k; h[2] += ez * k; } u.x += ex * k; u.z += ez * k; }
  at(u) {
    const s = u.s, T = this.time; if (!s.length) return null; let i = s.length - 1; while (i > 0 && s[i - 1][0] > T) i--; const b = s[i], a = s[i - 1]; if (!a || T >= b[0]) return b; const k = Math.max(0, (T - a[0]) / (b[0] - a[0] || 1)); let d = b[3] - a[3]; d = Math.atan2(Math.sin(d), Math.cos(d)); return [T, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + d * k];
  }
  tick() {
    this.frame++; const want = this.latest - LAG, e = want - this.time - DT; this.time += DT; this.time = Math.abs(e) > .6 ? want : Math.min(this.time + e * .06, this.latest + .1); const me = this.player;
    for (const u of this.units) { u.px = u.x; u.pz = u.z; if (u === me || !u.alive || !u.vis[0]) continue; const p = this.at(u); if (p) { u.x = p[1]; u.z = p[2]; u.ang = p[3]; } }
    if (me.atkT && this.time > me.atkEnd) { me.atkT = null; me.atkEnd = undefined; } if (me.atkT && !me.atkT.alive) me.atkT = null;
    this.seq++; this.send({ t: 'i', q: this.seq, s: me.stick ? [r2(me.stick.x), r2(me.stick.z)] : 0, a: me.atkT?.id || 0, e: me.atkEnd == null ? undefined : r2(me.atkEnd - this.time), w: +(this.time - me.swingAt < .3), b: +me.autoBuy }); me.swingAt = undefined;
    this.moveMe(me); for (let i = 0; i < 4; i++) if (me.cds[i] > 0) me.cds[i] -= DT; for (let i = 0; i < 2; i++) if (me.sumCd[i] > 0) me.sumCd[i] -= DT;
    if (this.frame % 5 === 0) for (const h of this.heroes) h.bush = bushAt(h.x, h.z);
    for (const p of this.projs) { p.px = p.x; p.pz = p.z; p.x += Math.cos(p.a) * p.speed * DT; p.z += Math.sin(p.a) * p.speed * DT; } for (const z of this.zones) z.t += DT;
  }
  // 自己的角色先在本機移動，不必等房主回應
  moveMe(u) {
    if (!u.alive) { this.hist = []; this.pred = 0; return; } const free = !u.dash && !u.lock && !this.has(u, 'stun') && !this.has(u, 'root');
    if (u.stick && free) { this.pred = .4; if (!u.winding) this.toward(u, u.x + u.stick.x * 5, u.z + u.stick.z * 5, DT); else u.ang = this.at(u)?.[3] ?? u.ang; this.confine(u); } else this.pred -= DT;
    if (this.pred > 0 && free) { this.hist.push([this.seq, u.x, u.z]); if (this.hist.length > 60) this.hist.shift(); if (!u.stick) { const p = this.at(u); if (p && u.winding) u.ang = p[3]; } return; }
    this.hist = []; const p = this.at(u); if (!p) return; const d = Math.hypot(p[1] - u.x, p[2] - u.z), k = d > 5 ? 1 : .4; u.x += (p[1] - u.x) * k; u.z += (p[2] - u.z) * k; u.ang = p[3];
  }
  // 指令：先在本機檢查，再交給房主執行
  tell(c, o = {}) { this.send({ t: 'c', c, ...o }); }
  command(u, o) { if (!u.alive) return; u.order = o; u.recall = 0; this.orderT = this.time + .35; this.tell('order', o ? { o: o.type, id: o.target?.id, x: r2(o.x || 0), z: r2(o.z || 0) } : {}); }
  cast(u, i, x, z) {
    if (!this.skillReady(u, i)) return false; const s = u.def.skills[i]; if (s.aim === 'unit' && !this.nearestEnemy(u, x, z, 4, e => dist(e, u) < 11.5)) return false;
    this.tell('cast', { i, x: r2(x), z: r2(z) }); u.cds[i] = s.cd * (1 - u.st.cdr); u.mp -= s.mp; u.recall = 0; this.holdT = this.time + .3; if (s.aim !== 'self') u.ang = Math.atan2(z - u.z, x - u.x); return true;
  }
  flash(u, x, z) { if (!u.alive || u.sumCd[0] > 0 || this.has(u, 'stun') || u.dash) return false; this.tell('flash', { x: r2(x), z: r2(z) }); u.sumCd[0] = 100; this.holdT = this.time + .3; return true; }
  mend(u) { if (!u.alive || u.sumCd[1] > 0) return false; this.tell('mend'); u.sumCd[1] = 75; this.holdT = this.time + .3; return true; }
  startRecall(u) { if (u.alive && !u.recall && !this.has(u, 'stun')) { u.stick = null; this.tell('recall'); } }
  buy(u, id) { if (!super.buy(u, id)) return false; this.tell('buy', { id }); return true; }
  sell(u, k) { if (!u.items[k]) return; super.sell(u, k); this.tell('sell', { i: k }); }
}
export const validHero = id => typeof id === 'string' && Object.hasOwn(HEROES, id);
