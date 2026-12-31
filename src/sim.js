import { LANES, CAMPS, PICKUPS, BEAST, BELL, TOWERS, CORES, SPAWN, WALLS, Nav, bushAt, clamp, dist, closestOnSeg, HW, HH } from './map.js';
import { HEROES } from './heroes.js';
import { ITEMS, BUILDS, itemCost } from './items.js';
import { aiThink, teamPlan } from './ai.js';

export const DT = 1 / 30;
export const MAX_LEVEL = 15;
export const REALMS = ['聚息', '凝脈', '化海', '照神', '通霄'];
export const realm = l => REALMS[Math.ceil(l / 3) - 1] + ['初期', '中期', '圓滿'][(l - 1) % 3];
export const xpNeed = l => 80 + 30 * l;
export const SKILL_LV = [1, 2, 4, 1]; // 一式、二式、絕學、身法
const MINION = {
  melee: { hp: 460, atk: 15, as: .8, range: 2, r: .6, gold: 38, xp: 40 },
  ranged: { hp: 290, atk: 24, as: .7, range: 8, r: .55, gold: 30, xp: 34 },
  elite: { hp: 1300, atk: 48, as: .7, range: 2.4, r: .95, gold: 70, xp: 75 },
};
const MONSTER = {
  wisp: { n: '螢燼小妖', hp: 480, atk: 22, r: .7, gold: 45, xp: 90, cd: 35 },
  golem: { n: '苔紋石靈', hp: 1050, atk: 36, r: 1.1, gold: 80, xp: 145, cd: 50 },
  fox: { n: '霧尾靈狐', hp: 850, atk: 34, r: .9, gold: 75, xp: 130, cd: 50 },
  boar: { n: '炎脊山彘', hp: 1050, atk: 40, r: 1.1, gold: 85, xp: 145, cd: 50 },
  deer: { n: '赤角靈鹿', hp: 1500, atk: 48, r: 1.2, gold: 100, xp: 190, cd: 75, buff: 'red' },
  toad: { n: '碧晶寒蟾', hp: 1500, atk: 48, r: 1.2, gold: 100, xp: 190, cd: 75, buff: 'blue' },
  beast: { n: '玄淵蛟', hp: 7500, atk: 150, r: 2.6, gold: 150, xp: 250, cd: 180 },
};

export const PICKUP = {
  herb: { n: '朝露草', cd: 45, xp: 45, heal: .18, c: 0x9df08a },
  orb: { n: '聚靈珠', cd: 40, xp: 100, c: 0x9fd4ff },
  ore: { n: '靈石簇', cd: 55, xp: 40, gold: 80, c: 0xffd86b },
};
export const TEAM_N = ['霜霄宗', '赤淵教'];

// mode：'five' 三路五人，'duel' 只走中路的一對一。human：由真人操控的英雄（單機為 player，聯機時雙方都是）
export class Sim {
  constructor({ blue, red, player = -1, difficulty = 1, seed = Date.now(), mode = 'five', humans = [] }) {
    this.mode = mode; this.lanes = mode === 'duel' ? [1] : [0, 1, 2];
    this.seed = seed >>> 0; this.time = 0; this.units = []; this.heroes = []; this.projs = []; this.zones = []; this.events = []; this.timers = [];
    this.id = 1; this.difficulty = difficulty; this.kills = [0, 0]; this.winner = -1; this.nextWave = 10; this.wave = 0; this.frame = 0;
    this.nav = new Nav(); this.plans = [{ kind: 'lane', t: 0 }, { kind: 'lane', t: 0 }]; this.teamBuff = [0, 0]; this.bellTeam = [0, 0]; this.reveal = [0, 0];
    this.bell = { ...BELL, ready: false, next: 120, prog: 0, team: -1 }; this.firstBlood = false;
    const bk = mode === 'duel' ? .6 : 1; for (const t of TOWERS) if (this.lanes.includes(t.lane)) this.add({ type: 'tower', ...t, r: 1.6, hp: (t.tier === 1 ? 3000 : 3600) * bk, base: { atk: t.tier === 1 ? 150 : 175, as: .85, range: 12, armor: 45, mr: 45 }, big: 1 });
    for (const c of CORES) this.add({ type: 'core', ...c, r: 3, hp: 5500 * bk, base: { atk: 190, as: 1, range: 13, armor: 45, mr: 45 }, big: 1 });
    this.rebuildNav();
    this.camps = CAMPS.map((c, i) => ({ ...c, i, next: 30, unit: null })); this.camps.push({ ...BEAST, i: this.camps.length, kind: 'beast', side: 2, next: 240, unit: null }); this.picks = PICKUPS.map((p, i) => ({ ...p, i, ready: false, next: 20 }));
    [blue, red].forEach((ids, team) => { const roles = mode === 'duel' ? ids.map(() => 1) : assignRoles(ids); ids.forEach((h, i) => this.addHero(h, team, roles[i], team === 0 && i === player)); });
    this.player = this.heroes.find(h => h.isPlayer) || null; for (const h of this.heroes) h.human = h.isPlayer || humans.includes(h.team);
    this.updateVision();
  }
  rnd() { let t = this.seed = (this.seed + 0x6d2b79f5) | 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  add(u) {
    Object.assign(u, { id: this.id++, maxHp: u.hp, px: u.x, pz: u.z, ang: u.team === 1 ? Math.PI : 0, alive: true, buffs: [], atkCd: 0, wind: 0, order: null, path: null, vis: [true, true], st: {}, revealT: 0, lastHurt: -99, hurtBy: new Map(), acq: this.rnd() * .3 });
    this.units.push(u); this.recalc(u); return u;
  }
  addHero(hid, team, role, isPlayer) {
    const d = HEROES[hid], n = this.heroes.filter(h => h.team === team).length, sp = SPAWN[team], base = d.base;
    const u = this.add({ type: 'hero', hid, def: d, team, role, isPlayer, x: sp.x, z: sp.z + (n - 2) * 2.2, r: .8, hp: base.hp, base, level: 1, xp: 0, gold: 500, items: [], k: 0, d: 0, a: 0, cs: 0, dealt: 0, cds: [0, 0, 0, 0], sumCd: [0, 0], mp: base.mp, maxMp: base.mp, stack: 0, stackT: null, streak: 0, recall: 0, autoBuy: true, ai: { t: this.rnd() * .5, lane: role === 'jungle' ? 1 : role } });
    this.heroes.push(u); this.recalc(u); u.hp = u.maxHp; u.mp = u.maxMp;
  }
  emit(t, o) { if (this.events.length < 3000) this.events.push({ t, ...o }); }
  fx(kind, o) { this.emit('fx', { kind, ...o }); }
  later(t, fn) { this.timers.push({ t: this.time + t, fn }); }
  rebuildNav() { this.blocks = this.units.filter(u => u.alive && (u.type === 'tower' || u.type === 'core')).map(u => ({ x: u.x, z: u.z, r: u.r, id: u.id })); this.nav.rebuild(this.blocks); }

  // ---------- 屬性 ----------
  recalc(u) {
    const b = u.base, s = u.st, L = (u.level || 1) - 1, m = {};
    for (const f of u.buffs) if (f.mods) for (const k in f.mods) m[k] = (m[k] || 0) + f.mods[k];
    const it = {};
    if (u.items) for (const i of u.items) { const q = ITEMS[i].s; for (const k in q) it[k] = (it[k] || 0) + q[k]; }
    const g = k => (m[k] || 0) + (it[k] || 0);
    const tb = this.teamBuff[u.team] > this.time && u.type === 'hero' ? 1.15 : 1;
    s.atk = ((b.atk || 0) + L * (b.atkL || 0) + g('atk')) * tb; s.ap = g('ap') * (1 + g('apPct')) * tb;
    s.armor = (b.armor || 0) + L * (b.armorL || 0) + g('armor'); s.mr = (b.mr || 0) + L * (b.mrL || 0) + g('mr');
    s.as = Math.min(2.4, (b.as || .7) * (1 + L * .022 * (u.type === 'hero') + g('as')));
    let slow = 0; for (const f of u.buffs) if (f.slow) slow = Math.max(slow, f.slow);
    s.ms = ((b.ms || 4.6) + (it.ms || 0)) * (1 + (m.msPct || 0)) * (1 - slow); s.range = b.range || 2;
    s.crit = Math.min(1, g('crit')); s.critDmg = 1.75 + g('critDmg'); s.ls = g('ls'); s.cdr = Math.min(.4, g('cdr')); s.apen = g('apen'); s.mpen = g('mpen'); s.reduce = m.reduce || 0; s.onHit = m.onHit || 0; s.healPct = g('healPct');
    s.regen = u.type === 'hero' ? 2 + L * .4 + g('regen') : 0; s.mreg = (4 + L * .45) * (1 + (m.mregPct || 0));
    s.vision = u.type === 'hero' ? 17 : u.type === 'minion' ? 11 : 16;
    if (u.type === 'hero') { const mh = b.hp + L * b.hpL + g('hp'), mm = b.mp + L * b.mpL; if (mh !== u.maxHp) { u.hp = Math.min(mh, u.hp + Math.max(0, mh - u.maxHp)); u.maxHp = mh; } if (mm !== u.maxMp) { u.mp += mm - u.maxMp; u.maxMp = mm; } }
  }
  shieldOf(u) { let s = 0; for (const b of u.buffs) s += b.shield || 0; return s; }
  has(u, k) { return u.buffs.some(b => b[k]); }
  buff(u, b) { if (!u.alive) return; const i = u.buffs.findIndex(x => x.id === b.id); b.max = b.dur; if (i >= 0) { b.dur = Math.max(b.dur, 0); u.buffs[i] = b; } else u.buffs.push(b); this.recalc(u); }
  shield(src, u, v, dur) { this.buff(u, { id: 'sh' + src.id, dur, shield: v * (1 + (src.st.healPct || 0)) }); }
  cc(u, b) { if (!u.alive || u.type === 'tower' || u.type === 'core' || this.has(u, 'untarget')) return; if (u.kind === 'beast') b.dur *= .25; this.buff(u, b); }
  slow(u, v, dur) { this.cc(u, { id: 'slow' + v, dur, slow: v }); }
  stun(u, dur) { this.cc(u, { id: 'stun', dur, stun: 1 }); if (u.type === 'hero') { u.wind = 0; u.recall = 0; } }
  root(u, dur) { this.cc(u, { id: 'root', dur, root: 1 }); }
  lock(u, t) { u.lock = t; u.path = null; }

  // ---------- 傷害 ----------
  canHit(src, t) { return t.alive && t.team !== src.team && !this.has(t, 'untarget') && !this.immune(t); }
  immune(t) {
    if (t.type === 'tower' && t.tier === 2) return this.units.some(o => o.type === 'tower' && o.alive && o.team === t.team && o.lane === t.lane && o.tier === 1);
    if (t.type === 'core') return !this.units.some(o => o.type === 'tower' && !o.alive && o.team === t.team && o.tier === 2);
    return false;
  }
  damage(src, t, amt, type, o = {}) {
    if (!t.alive || this.has(t, 'untarget') || this.immune(t) || this.winner >= 0) return 0;
    const building = t.type === 'tower' || t.type === 'core';
    if (building) {
      if (o.skill) amt *= .35;
      if (!this.units.some(m => m.type === 'minion' && m.alive && m.team === src.team && dist(m, t) < 13)) amt *= .25;
    }
    if (type !== 't') { let a = type === 'p' ? t.st.armor * (1 - (src.st.apen || 0)) : t.st.mr * (1 - (src.st.mpen || 0)); amt *= 100 / (100 + a); }
    amt *= 1 - (t.st.reduce || 0);
    if (src.type === 'hero') {
      if (src.hid === 'zhi' && t.hp / t.maxHp < .4 && !building) amt *= 1.18;
      if (o.skill && !building) {
        if (src.hid === 'zhu') this.buff(t, { id: 'burn', dur: 3, dot: 5 + src.level * 1.8 + src.st.ap * .05, src });
        if (src.items.some(i => ITEMS[i].u === 'frost')) this.slow(t, .2, 1);
      }
    }
    if (src.type === 'minion' && t.type === 'hero') amt *= .6;
    const real = amt;
    for (const b of t.buffs) if (b.shield) { const q = Math.min(b.shield, amt); b.shield -= q; amt -= q; }
    t.hp -= amt; t.lastHurt = this.time; 
    if (src.type === 'hero') {
      src.lastFight = this.time;
      if (t.type === 'hero') { src.dealt += real; t.hurtBy.set(src.id, this.time); src.revealT = Math.max(src.revealT, 1); t.aggro = src; for (const w of this.units) if (w.type === 'tower' && w.alive && w.team === t.team && dist(w, src) < w.st.range + 1) w.focus = src; }
      if (o.basic && src.st.ls && !building) this.heal(src, src, real * src.st.ls, 1);
    }
    if (t.type === 'hero') t.recall = 0;
    if (t.type === 'monster') t.target ||= src;
    if (t.type === 'minion' && (!t.target || t.target.type !== 'minion') && src.type === 'minion') t.target = src;
    if (o.basic && t.type === 'hero' && t.items.some(i => ITEMS[i].u === 'thorn') && src.type !== 'tower' && src.type !== 'core') this.damage(t, src, real * .15, 'm', { thorn: 1 });
    this.emit('hit', { x: t.x, z: t.z, amt: Math.round(real), type, crit: o.crit, src, tgt: t });
    if (t.hp <= 0) this.kill(t, src);
    return real;
  }
  heal(src, u, v, quiet) { if (!u.alive) return; v *= 1 + (quiet ? 0 : src.st.healPct || 0); const a = Math.min(v, u.maxHp - u.hp); u.hp += a; if (a > 5) { this.emit('heal', { x: u.x, z: u.z, amt: Math.round(a), tgt: u, src }); if (!quiet) this.fx('heal', { u }); } }
  gainXp(h, v) { if (h.level >= MAX_LEVEL) return; h.xp += v * (this.mode === 'duel' ? .6 : 1); while (h.level < MAX_LEVEL && h.xp >= xpNeed(h.level)) { h.xp -= xpNeed(h.level); h.level++; this.recalc(h); this.emit('level', { u: h }); } }
  gold(h, v, x, z) { h.gold += v; if (h.human) this.emit('gold', { u: h, amt: Math.round(v), x, z }); }
  kill(t, src) {
    t.alive = false; t.hp = 0; t.deadAt = this.time; t.buffs = []; t.path = null; t.dash = null; t.wind = 0; this.emit('death', { u: t, src });
    const near = team => this.heroes.filter(h => h.alive && h.team === team && dist(h, t) < 17);
    if (t.type === 'minion') {
      const hs = near(1 - t.team), c = MINION[t.kind], k = hs.length, sh = k > 1 ? 1.45 / k : 1;
      for (const h of hs) { this.gainXp(h, c.xp * sh); if (h === src) { h.cs++; this.gold(h, c.gold, t.x, t.z); } else this.gold(h, c.gold * .4 / k, t.x, t.z); }
    } else if (t.type === 'monster') {
      const c = MONSTER[t.kind]; t.camp.next = this.time + c.cd; t.camp.unit = null;
      if (src.type === 'hero') {
        if (t.kind === 'beast') {
          this.teamBuff[src.team] = this.time + 90; for (const h of this.heroes) if (h.team === src.team) { this.gold(h, c.gold, h.x, h.z); this.gainXp(h, c.xp); this.recalc(h); }
          this.emit('announce', { text: '玄淵蛟伏誅！擊殺方威能大漲，符兵獲得強化', team: src.team, big: 1 });
        } else { src.cs++; this.gold(src, c.gold, t.x, t.z); for (const h of near(src.team)) this.gainXp(h, h === src ? c.xp : c.xp * .3); if (c.buff === 'red') this.buff(src, { id: 'red', dur: 75, mods: { atk: 12, ap: 18 }, burnHit: 1 }); if (c.buff === 'blue') this.buff(src, { id: 'blue', dur: 75, mods: { mregPct: 1.5, cdr: .1 } }); }
      }
    } else if (t.type === 'tower') {
      const e = 1 - t.team; for (const h of this.heroes) if (h.team === e) { this.gold(h, 120 + (dist(h, t) < 18 ? 80 : 0), h.x, h.z); this.gainXp(h, 60); }
      this.rebuildNav(); this.emit('announce', { text: '擊碎敵方劍碑！', alt: '我方劍碑崩毀', team: e }); this.plans[0].t = this.plans[1].t = 0;
    } else if (t.type === 'core') { this.winner = 1 - t.team; this.emit('end', { winner: this.winner, u: t }); }
    else if (t.type === 'hero') {
      let killer = src.type === 'hero' ? src : null; const recent = [...t.hurtBy].filter(([, tm]) => this.time - tm < 10).sort((a, b) => b[1] - a[1]).map(([id]) => this.heroes.find(h => h.id === id));
      if (!killer) killer = recent[0] || null; const as = recent.filter(h => h !== killer);
      t.d++; t.respawn = this.time + Math.min(42, 6 + t.level * 1.5 + this.time / 60 * .7); t.hurtBy.clear(); t.order = null; t.ai.retreat = false; t.recall = 0; t.stack = 0;
      this.kills[1 - t.team]++;
      const val = clamp(260 + t.streak * 60 - (t.d - t.k > 4 ? 100 : 0), 120, 600);
      if (killer) { killer.k++; killer.streak++; this.gold(killer, val + (this.firstBlood ? 0 : 100), t.x, t.z); this.gainXp(killer, (60 + t.level * 22) / (1 + as.length * .4)); killer.multi = this.time - (killer.multiT ?? -99) < 10 ? (killer.multi || 1) + 1 : 1; killer.multiT = this.time; }
      for (const h of as) { h.a++; this.gold(h, val * .45, t.x, t.z); this.gainXp(h, (40 + t.level * 14) / (1 + as.length * .4)); }
      for (const h of [killer, ...as]) if (h) h.def.skills.forEach((s, i) => { if (s.reset) h.cds[i] = 0; });
      this.emit('kill', { killer, victim: t, by: src, first: !this.firstBlood && !!killer, multi: killer?.multi || 0, streak: killer?.streak || 0, shut: t.streak >= 3 }); if (killer) this.firstBlood = true; t.streak = 0;
    }
  }

  // ---------- 技能工具 ----------
  around(u, x, z, r, fn) { for (const t of [...this.units]) if (this.canHit(u, t) && Math.hypot(t.x - x, t.z - z) < r + t.r * .7) fn(t); }
  cone(u, a, r, w, fn) { this.around(u, u.x, u.z, r, t => { let d = Math.atan2(t.z - u.z, t.x - u.x) - a; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < w / 2 || dist(u, t) < 1.6) fn(t); }); }
  line(u, a, len, w, delay, c, hit) { this.zones.push({ id: this.id++, shape: 'line', src: u, team: u.team, x: u.x, z: u.z, a, len, w, delay, max: delay, dur: 0, c, hit, t: 0 }); }
  zone(u, o) { this.zones.push({ id: this.id++, shape: 'circle', src: u, team: u.team, every: .5, dur: 0, t: 0, next: 0, max: o.delay, ...o }); }
  shoot(u, a, o) { this.projs.push({ id: this.id++, src: u, team: u.team, x: u.x, z: u.z, px: u.x, pz: u.z, a, trav: 0, hitSet: new Set(), ...o }); }
  dash(u, x, z, speed, end, pass) {
    if (!u.alive) return; if (this.has(u, 'root') && !u.dash && end !== undefined) { end?.(); return; }
    const p = this.nav.free(x, z); u.path = null; u.dash = { x: p.x, z: p.z, speed, end, pass, t: 0 }; if (end !== undefined) u.ang = Math.atan2(p.z - u.z, p.x - u.x);
  }
  blink(u, x, z) { const p = this.nav.free(x, z); u.ang = Math.atan2(p.z - u.z, p.x - u.x); u.x = u.px = p.x; u.z = u.pz = p.z; u.path = null; u.dash = null; }
  nearestEnemy(u, x, z, r, f) { let b = null, bd = r; for (const t of this.units) if (this.canHit(u, t) && t.vis[u.team] && t.type !== 'tower' && t.type !== 'core' && (!f || f(t))) { const d = Math.hypot(t.x - x, t.z - z) - (t.type === 'hero' ? 1.5 : 0); if (d < bd) { bd = d; b = t; } } return b; }

  // ---------- 指令 ----------
  command(u, o) { if (!u.alive) return; u.order = o; u.recall = 0; u.path = null; if (o && o.type !== 'attack') u.wind = 0; if (o?.type === 'move') u.path = this.nav.path(u.x, u.z, o.x, o.z); }
  skillReady(u, i) { const s = u.def.skills[i]; return u.alive && u.level >= SKILL_LV[i] && u.cds[i] <= 0 && u.mp >= s.mp && !this.has(u, 'stun') && !u.lock && !u.dash; }
  cast(u, i, x, z) {
    if (!this.skillReady(u, i)) return false; const s = u.def.skills[i];
    if (s.aim === 'point') { const d = Math.hypot(x - u.x, z - u.z); if (d > s.range) { x = u.x + (x - u.x) / d * s.range; z = u.z + (z - u.z) / d * s.range; } }
    if (s.aim !== 'self' && Math.hypot(x - u.x, z - u.z) > .05) u.ang = Math.atan2(z - u.z, x - u.x);
    u.recall = 0; if (s.fn(this, u, x, z) === false) return false;
    u.wind = 0; u.mp -= s.mp; u.cds[i] = s.cd * (1 - u.st.cdr); u.revealT = 1; this.emit('cast', { u, i }); return true;
  }
  flash(u, x, z) { if (!u.alive || u.sumCd[0] > 0 || this.has(u, 'stun') || u.dash) return false; const d = Math.hypot(x - u.x, z - u.z) || 1, k = Math.min(1, 7.5 / d); this.fx('burst', { x: u.x, z: u.z, r: 1.6, c: 0xe9f7ff }); this.blink(u, u.x + (x - u.x) * k, u.z + (z - u.z) * k); this.fx('burst', { x: u.x, z: u.z, r: 1.6, c: 0xe9f7ff }); u.sumCd[0] = 100; u.recall = 0; if (u.order?.type === 'move') u.order = null; return true; }
  mend(u) { if (!u.alive || u.sumCd[1] > 0) return false; this.heal(u, u, u.maxHp * .22); this.buff(u, { id: 'mend', dur: 2, mods: { msPct: .2 } }); u.sumCd[1] = 75; return true; }
  startRecall(u) { if (!u.alive || u.recall || this.has(u, 'stun')) return; u.order = null; u.path = null; u.wind = 0; u.recall = 5; }
  buy(u, id) {
    const c = itemCost(id, u.items); if (u.gold < c) return false;
    const left = [...u.items]; for (const f of ITEMS[id].from || []) { const k = left.indexOf(f); if (k >= 0) left.splice(k, 1); }
    if (left.length >= 6 || (left.includes(id) && (ITEMS[id].from || id === 'boots'))) return false;
    u.gold -= c; u.items = [...left, id]; this.recalc(u); this.emit('buy', { u, id }); return true;
  }
  sell(u, k) { const id = u.items[k]; if (!id) return; u.items.splice(k, 1); u.gold += Math.round(ITEMS[id].g * .6); this.recalc(u); }
  nextItem(u) { return BUILDS[u.def.role].find(id => !u.items.includes(id) && !u.items.some(o => (ITEMS[o].from || []).includes(id))); }

  // ---------- 主迴圈 ----------
  tick() {
    if (this.winner >= 0) return; const dt = DT; this.time += dt; this.frame++;
    for (const t of this.timers) if (t.t <= this.time) t.fn(); this.timers = this.timers.filter(t => t.t > this.time);
    if (this.time >= this.nextWave) this.spawnWave();
    this.updateCamps(); this.updateBell(dt); this.updatePicks();
    if (this.frame % 5 === 0) this.updateVision();
    for (let i = 0; i < 2; i++) if ((this.plans[i].t -= dt) <= 0) this.plans[i] = teamPlan(this, i);
    for (const u of this.units) { u.px = u.x; u.pz = u.z; }
    for (const u of [...this.units]) { if (!u.alive) { if (u.type === 'hero' && this.time >= u.respawn) this.respawn(u); continue; } this.updateUnit(u, dt); if (this.winner >= 0) return; }
    this.collide(); this.updateProjs(dt); this.updateZones(dt);
    this.units = this.units.filter(u => u.alive || u.type === 'hero' || u.type === 'tower' || u.type === 'core');
  }
  respawn(u) { const s = SPAWN[u.team]; u.alive = true; u.x = u.px = s.x; u.z = u.pz = s.z; u.hp = u.maxHp; u.mp = u.maxMp; u.buffs = []; u.lock = 0; this.recalc(u); u.hp = u.maxHp; this.emit('spawn', { u }); }
  spawnWave() {
    this.wave++; this.nextWave = this.time + 26; const mins = this.time / 60, k = 1 + mins * .075 + (this.mode === 'duel' ? Math.max(0, mins - 6) * .22 : Math.max(0, mins - 13) * .16);
    for (let team = 0; team < 2; team++) for (const lane of this.lanes) {
      const super_ = this.units.some(t => t.type === 'tower' && !t.alive && t.team !== team && t.lane === lane && t.tier === 2), emp = this.teamBuff[team] > this.time || this.bellTeam[team] > this.time;
      const list = ['melee', 'melee', 'melee', 'ranged', 'ranged']; if (super_ || emp || this.wave % 4 === 0) list.push('elite');
      const pts = team ? [...LANES[lane]].reverse() : LANES[lane];
      list.forEach((kind, i) => this.later(i * .55, () => { const c = MINION[kind], q = k * (emp ? 1.3 : 1); this.add({ type: 'minion', kind, team, lane, x: pts[0][0], z: pts[0][1] + (i % 2 - .5), r: c.r, hp: c.hp * q, wp: 1, emp, base: { atk: c.atk * q, as: c.as, range: c.range, ms: 4.7, armor: mins * 1.2, mr: mins * 1.2 } }); }));
    }
  }
  updateCamps() {
    for (const c of this.camps) if (!c.unit && this.time >= c.next) {
      const m = MONSTER[c.kind], k = 1 + this.time / 60 * .055;
      c.unit = this.add({ type: 'monster', kind: c.kind, name: m.n, team: 2, camp: c, x: c.x, z: c.z, r: m.r, hp: m.hp * k, big: c.kind === 'beast', base: { atk: m.atk * k, as: .7, range: c.kind === 'beast' ? 5 : 2.4, ms: 6, armor: 20, mr: 20 } });
      if (c.kind === 'beast') this.emit('announce', { text: '玄淵蛟自南側寒潭甦醒', team: 2 });
    }
  }
  updatePicks() {
    for (const p of this.picks) {
      if (!p.ready) { if (this.time >= p.next) p.ready = true; continue; }
      const u = this.heroes.find(h => h.alive && Math.hypot(h.x - p.x, h.z - p.z) < 1.9); if (!u) continue; const c = PICKUP[p.kind];
      p.ready = false; p.next = this.time + c.cd; this.gainXp(u, c.xp); if (c.gold) this.gold(u, c.gold, p.x, p.z); if (c.heal) { this.heal(u, u, u.maxHp * c.heal); u.mp = Math.min(u.maxMp, u.mp + u.maxMp * c.heal); }
      this.emit('pick', { u, kind: p.kind, x: p.x, z: p.z });
    }
  }
  updateBell(dt) {
    const b = this.bell; if (!b.ready) { if (this.time >= b.next) { b.ready = true; b.prog = 0; this.emit('announce', { text: '北側問心鐘甦醒，入陣 5 息即可敲響', team: 2 }); } return; }
    const n = [0, 0]; for (const h of this.heroes) if (h.alive && dist(h, b) < b.r) n[h.team]++;
    if (n[0] && n[1]) return; const t = n[0] ? 0 : n[1] ? 1 : -1;
    if (t < 0) { b.prog = Math.max(0, b.prog - dt); return; } if (b.team !== t) { b.team = t; b.prog = 0; } b.prog += dt / 5 * (1 + .2 * (n[t] - 1));
    if (b.prog >= 1) { b.ready = false; b.next = this.time + 130; b.prog = 0; this.bellTeam[t] = this.time + 40; this.reveal[t] = this.time + 12; for (const h of this.heroes) if (h.team === t) this.gold(h, 60, h.x, h.z); this.fx('ring', { x: b.x, z: b.z, r: 18, c: t ? 0xe06a4a : 0x5fa8ff }); this.emit('announce', { text: `${TEAM_N[t]}敲響問心鐘！敵蹤盡現，符兵強化`, team: t, big: 1 }); }
  }
  updateVision() {
    const vs = [[], []]; for (const u of this.units) if (u.alive && u.team < 2) vs[u.team].push([u, bushAt(u.x, u.z)]);
    for (const u of this.units) {
      const b = u.type === 'hero' ? bushAt(u.x, u.z) : -1; u.bush = b;
      for (let t = 0; t < 2; t++) { if (u.team === t || u.type === 'tower' || u.type === 'core') { u.vis[t] = true; continue; } let v = u.type === 'hero' && this.reveal[t] > this.time; if (!v) for (const [w, wb] of vs[t]) { const d = dist(w, u); if (d < w.st.vision && (b < 0 || wb === b || d < 3.5 || u.revealT > 0)) { v = true; break; } } u.vis[t] = v; }
    }
  }
  updateUnit(u, dt) {
    let dirty = false;
    for (const b of u.buffs) { b.dur -= dt; if (b.dot) { b.acc = (b.acc || 0) + dt; if (b.acc >= .5) { b.acc -= .5; this.damage(b.src, u, b.dot / 2, 'm', { dot: 1 }); if (!u.alive) return; } } if (b.dur <= 0 || b.shield <= 0) dirty = true; }
    if (dirty) { u.buffs = u.buffs.filter(b => b.dur > 0 && !(b.shield <= 0)); this.recalc(u); }
    u.atkCd -= dt; if (u.revealT > 0) u.revealT -= dt;
    if (u.type === 'hero') this.updateHero(u, dt);
    if (u.dash) { const d = u.dash, dx = d.x - u.x, dz = d.z - u.z, l = Math.hypot(dx, dz), s = d.speed * dt; d.t += dt; if (l <= s || d.t > 1.2) { u.x = d.x; u.z = d.z; u.dash = null; d.end?.(); } else { u.x += dx / l * s; u.z += dz / l * s; if (d.pass?.()) { u.dash = null; const p = this.nav.free(u.x, u.z); u.x = p.x; u.z = p.z; } } return; }
    if (u.lock > 0) { u.lock -= dt; if (u.lock <= 0) u.lock = 0; return; }
    if (this.has(u, 'stun')) { u.wind = 0; return; }
    if (u.wind > 0) { const t = u.windT; if (!this.canHit(u, t) || dist(u, t) > u.st.range + t.r + u.r + 3) { u.wind = 0; u.atkCd = Math.min(u.atkCd, .1); } else { u.ang = Math.atan2(t.z - u.z, t.x - u.x); u.wind -= dt; if (u.wind <= 0) { u.wind = 0; this.strike(u, t); } return; } }
    if (u.type === 'hero') this.actHero(u, dt); else if (u.type === 'minion') this.actMinion(u, dt); else if (u.type === 'monster') this.actMonster(u, dt); else this.actTower(u);
  }
  updateHero(u, dt) {
    if (this.time > 10) { u.gold += 2.6 * dt; this.gainXp(u, 1.4 * dt); } const sp = SPAWN[u.team], home = dist(u, sp) < 9; const f = home ? .14 * dt : 0;
    u.hp = Math.min(u.maxHp, u.hp + u.st.regen * dt + f * u.maxHp); u.mp = Math.min(u.maxMp, u.mp + u.st.mreg * dt + f * u.maxMp);
    for (let i = 0; i < 4; i++) if (u.cds[i] > 0) u.cds[i] -= dt; for (let i = 0; i < 2; i++) if (u.sumCd[i] > 0) u.sumCd[i] -= dt;
    if (this.frame % 30 === u.id % 30) {
      if (this.teamBuff[u.team] && Math.abs(this.teamBuff[u.team] - this.time) < 2) this.recalc(u);
      if (u.hid === 'heng') for (const h of this.heroes) if (h.alive && h.team === u.team && dist(h, u) < 11) h.hp = Math.min(h.maxHp, h.hp + 3 + u.level * .7);
      if (u.hid === 'pan' && this.time - u.lastHurt > 6 && this.time - (u.lastFight ?? -9) > 6 && !u.buffs.some(b => b.id === 'moss')) this.buff(u, { id: 'moss', dur: 999, shield: u.maxHp * .1 });
      if (u.autoBuy) { const n = this.nextItem(u); if (n) { if (u.items.length >= 6 && !(ITEMS[n].from || []).some(f => u.items.includes(f))) { const k = u.items.findIndex(i => ITEMS[i].g < 400); if (k >= 0 && u.gold >= ITEMS[n].g) this.sell(u, k); } this.buy(u, n); } }
      for (const h of this.heroes) if (h.team !== u.team && h.alive && dist(h, sp) < 9) this.damage({ team: u.team, st: {}, type: 'core' }, h, h.maxHp * .08, 't');
    }
    if (u.recall > 0) { u.recall -= dt; if (u.recall <= 0) { u.recall = 0; this.fx('burst', { x: u.x, z: u.z, r: 2, c: 0xbfdcff }); this.blink(u, sp.x, sp.z); } }
    if (!u.human || u.bot) { u.ai.t -= dt; if (u.ai.t <= 0) { u.ai.t = this.aiSkill(u) ? .22 : .42; aiThink(this, u); } }
  }
  // 敵方依難度反應；隊友固定為普通水準
  aiSkill(u) { return u.team === 0 && this.player ? 1 : this.difficulty; }
  startAttack(u, t) { u.ang = Math.atan2(t.z - u.z, t.x - u.x); const p = 1 / u.st.as; u.atkCd = p; u.wind = Math.min(.35, p * .28); u.windT = t; this.emit('attack', { u, dur: u.wind }); }
  // 附近沒有目標時的空揮：只有動作，不造成傷害
  swing(u) { if (u.wind > 0 || u.atkCd > 0 || this.time < u.swingEnd) return; if (u.stick) u.ang = Math.atan2(u.stick.z, u.stick.x); u.swingEnd = this.time + .42; this.emit('attack', { u, dur: .13, whiff: true }); }
  inRange(u, t, e = 0) { return dist(u, t) <= u.st.range + t.r * .8 + e; }
  engage(u, t, dt) {
    if (this.inRange(u, t)) { u.path = null; if (u.atkCd <= 0) this.startAttack(u, t); return; }
    if (!u.path?.length || (u.repath = (u.repath || 0) - dt) <= 0) { u.repath = .35; u.path = this.nav.path(u.x, u.z, t.x, t.z); }
    this.follow(u, dt);
  }
  actHero(u, dt) {
    if (this.time - u.swingAt < .3) this.swing(u); u.swingAt = undefined;
    if (u.atkT && this.time > u.atkEnd) { u.atkT = null; u.atkEnd = undefined; }
    if (u.stick) { u.recall = 0; const t = u.atkT; if (t && u.atkCd <= 0 && this.canHit(u, t) && t.vis[u.team] && this.inRange(u, t)) return this.startAttack(u, t); this.toward(u, u.x + u.stick.x * 5, u.z + u.stick.z * 5, dt); return; }
    if (u.recall) return; const o = u.order;
    if (o?.type === 'attack') { const t = o.target; if (!this.canHit(u, t) || !t.vis[u.team]) { u.order = null; u.path = null; } else return this.engage(u, t, dt); }
    if (o?.type === 'amove') { const t = this.acquire(u, u.st.range + 3); if (t) return this.engage(u, t, dt); if (!u.path?.length) { if (Math.hypot(o.x - u.x, o.z - u.z) < 1.5) { u.order = null; return; } u.path = this.nav.path(u.x, u.z, o.x, o.z); if (!u.path.length) u.order = null; } this.follow(u, dt); return; }
    if (o?.type === 'move') { this.follow(u, dt); if (!u.path?.length) u.order = null; return; }
    if (!o && u.human && !u.bot) { const t = this.acquire(u, u.st.range + 1); if (t && this.inRange(u, t) && u.atkCd <= 0) this.startAttack(u, t); }
  }
  acquire(u, r) {
    let b = null, bs = 1e9;
    for (const t of this.units) { if (t.team === u.team || !this.canHit(u, t) || !t.vis[u.team]) continue; if (t.type === 'monster' && !t.target) continue; const d = dist(u, t) - t.r * .8; if (d > r) continue; const s = d + (t.type === 'hero' ? -20 + t.hp / t.maxHp * 6 : t.type === 'minion' ? t.hp / t.maxHp * 4 : 6); if (s < bs) { bs = s; b = t; } }
    return b;
  }
  follow(u, dt) {
    if (!u.path?.length || this.has(u, 'root')) return; let step = u.st.ms * dt;
    while (step > 0 && u.path.length) { const p = u.path[0], dx = p.x - u.x, dz = p.z - u.z, l = Math.hypot(dx, dz); if (l > .01) u.ang = Math.atan2(dz, dx); if (l <= step) { u.x = p.x; u.z = p.z; step -= l; u.path.shift(); } else { u.x += dx / l * step; u.z += dz / l * step; step = 0; } }
  }
  toward(u, x, z, dt) { if (this.has(u, 'root')) return; const dx = x - u.x, dz = z - u.z, l = Math.hypot(dx, dz); if (l < .05) return; const s = Math.min(l, u.st.ms * dt); u.ang = Math.atan2(dz, dx); u.x += dx / l * s; u.z += dz / l * s; }
  actMinion(u, dt) {
    if ((u.acq -= dt) <= 0) {
      u.acq = .35; let t = u.target; if (t && (!this.canHit(u, t) || dist(u, t) > 11 || !t.vis[u.team])) t = null;
      if (!t || t.type === 'hero' || t.type === 'tower') { let bs = 1e9; for (const e of this.units) { if (e.team === u.team || e.team === 2 || !this.canHit(u, e) || !e.vis[u.team]) continue; const d = dist(u, e); if (d > 9 + e.r) continue; const s = d + (e.type === 'minion' ? 0 : e.type === 'hero' ? (e.lastFight > this.time - 1.5 ? 1 : 7) : 5); if (s < bs) { bs = s; t = e; } } }
      u.target = t;
    }
    const t = u.target; if (t && t.alive) { u.path = null; if (this.inRange(u, t)) { if (u.atkCd <= 0) this.startAttack(u, t); } else this.toward(u, t.x, t.z, dt); return; }
    if (u.path?.length) return this.follow(u, dt); if (Math.hypot(u.x - (u.sx ?? 999), u.z - u.sz) > .5) { u.sx = u.x; u.sz = u.z; u.stuckT = 0; } else if ((u.stuckT += dt) > 1) { u.stuckT = 0; const l = LANES[u.lane], [gx, gz] = l[u.team ? l.length - 1 - u.wp : u.wp]; u.path = this.nav.path(u.x, u.z, gx, gz); }
    const pts = LANES[u.lane], n = pts.length, i = u.team ? n - 1 - u.wp : u.wp; const [x, z] = pts[clamp(i, 0, n - 1)];
    const core = CORES[1 - u.team]; if (u.wp >= n - 1 && Math.hypot(x - u.x, z - u.z) < 4) { this.toward(u, core.x, core.z, dt); return; }
    if (Math.hypot(x - u.x, z - u.z) < 4 || (u.wp < n - 1 && u.wp > 0 && (u.team ? u.x < x - 1 : u.x > x + 1) && Math.abs(x) < 63)) u.wp = Math.min(n - 1, u.wp + 1); this.toward(u, x, z, dt);
  }
  actMonster(u, dt) {
    const h = u.camp; if (u.target && (!u.target.alive || Math.hypot(u.x - h.x, u.z - h.z) > 9 || dist(u, u.target) > 13 || this.has(u.target, 'untarget'))) { u.target = null; u.back = true; }
    if (u.back) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * .12 * dt); if (Math.hypot(u.x - h.x, u.z - h.z) < .5) u.back = false; else return this.toward(u, h.x, h.z, dt); }
    if (u.target) { if (this.inRange(u, u.target)) { if (u.atkCd <= 0) this.startAttack(u, u.target); } else this.toward(u, u.target.x, u.target.z, dt); } else if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * .08 * dt);
  }
  actTower(u) {
    if (u.atkCd > 0) return;
    if (this.immune(u) && u.type === 'core' && u.atkCd > 0) return; const ok = t => t && t.alive && this.canHit(u, t) && dist(u, t) < u.st.range + t.r;
    let t = ok(u.focus) ? u.focus : ok(u.target) ? u.target : null; if (!ok(u.focus)) u.focus = null;
    if (!t) { let bs = 1e9; for (const e of this.units) if (e.team === 1 - u.team && ok(e)) { const s = dist(u, e) + (e.type === 'hero' ? 50 : 0); if (s < bs) { bs = s; t = e; } } }
    if (t !== u.target) u.heat = 0; u.target = t; if (t && u.atkCd <= 0) { u.atkCd = 1 / u.st.as; const k = t.type === 'hero' ? 1 + (u.heat || 0) * .35 : t.type === 'minion' ? 1.5 : 1; u.heat = Math.min(4, (u.heat || 0) + 1); this.projs.push({ id: this.id++, src: u, team: u.team, x: u.x, z: u.z, px: u.x, pz: u.z, y: 6, target: t, speed: 24, kind: 'orb', c: u.team ? 0xff7a50 : 0x6fb4ff, hit: q => this.damage(u, q, u.st.atk * k, 'p', { basic: 1 }) }); }
  }
  strike(u, t) {
    const crit = u.st.crit && this.rnd() < u.st.crit; let d = u.st.atk * (crit ? u.st.critDmg : 1);
    const hit = q => {
      this.damage(u, q, d, 'p', { basic: 1, crit }); if (u.type !== 'hero') return; const soft = q.type !== 'tower' && q.type !== 'core';
      if (u.st.onHit && soft) this.damage(u, q, u.st.onHit, 'm', { proc: 1 });
      if (u.def.role === 'mage' || u.def.role === 'support') this.damage(u, q, u.st.ap * .25, 'm', { proc: 1 });
      if (u.buffs.some(b => b.burnHit) && soft) { this.buff(q, { id: 'redburn', dur: 2, dot: 8 + u.level * 2, src: u }); this.slow(q, .15, 1); }
      if (u.hid === 'shuang' && soft) this.slow(q, .12, 1);
      if (u.hid === 'yan' && ++u.stack >= 3) { u.stack = 0; this.damage(u, q, 15 + u.level * 5 + u.st.atk * .25, 'p', { proc: 1 }); this.heal(u, u, 14 + u.level * 5, 1); this.fx('slash', { x: u.x, z: u.z, a: u.ang, r: 3.2, c: 0x24333d }); }
      if (u.hid === 'lei' && ++u.stack >= 4) { u.stack = 0; this.fx('thunder', { x: q.x, z: q.z, c: 0xf7e27a }); this.around(u, q.x, q.z, 3, e => this.damage(u, e, 25 + u.level * 7 + u.st.ap * .3, 'm', { proc: 1 })); }
      if (u.hid === 'ling') { u.stack = u.stackT === q ? Math.min(5, u.stack + 1) : 1; u.stackT = q; this.buff(u, { id: 'gust', dur: 3, mods: { as: .06 * u.stack } }); }
    };
    if (u.st.range > 5) this.projs.push({ id: this.id++, src: u, team: u.team, x: u.x, z: u.z, px: u.x, pz: u.z, target: t, speed: 26, kind: 'shot', c: u.type === 'hero' ? u.def.c2 : u.team ? 0xff8a66 : 0x8cc4ff, hit });
    else hit(t);
  }
  updateProjs(dt) {
    for (const p of [...this.projs]) {
      p.px = p.x; p.pz = p.z; const s = p.speed * dt;
      if (p.target) { const t = p.target; if (!t.alive) { p.dead = true; continue; } const d = dist(p, t); if (d <= s + .3) { p.dead = true; if (!this.has(t, 'untarget')) p.hit(t); } else { p.a = Math.atan2(t.z - p.z, t.x - p.x); p.x += (t.x - p.x) / d * s; p.z += (t.z - p.z) / d * s; if (p.y) p.y = Math.max(1, p.y - 9 * dt); } continue; }
      p.x += Math.cos(p.a) * s; p.z += Math.sin(p.a) * s; p.trav += s;
      for (const t of this.units) {
        if (p.hitSet.has(t.id) || !this.canHit(p.src, t) || t.type === 'tower' || t.type === 'core' || (p.heroOnly && t.type !== 'hero')) continue;
        if (Math.hypot(t.x - p.x, t.z - p.z) < p.r + t.r) { p.hitSet.add(t.id); p.hit?.(t); if (!p.pierce) { p.dead = true; break; } }
      }
      if (p.trav >= p.range) p.dead = true; if (p.dead) p.end?.(p);
    }
    this.projs = this.projs.filter(p => !p.dead);
  }
  updateZones(dt) {
    for (const z of [...this.zones]) {
      z.t += dt; if (z.follow) { if (!z.follow.alive) { z.dead = true; continue; } z.x = z.follow.x; z.z = z.follow.z; } if (z.t < z.delay) continue;
      if (z.shape === 'line') { const ex = z.x + Math.cos(z.a) * z.len, ez = z.z + Math.sin(z.a) * z.len; for (const t of [...this.units]) if (this.canHit(z.src, t)) { const [cx, cz] = closestOnSeg(t.x, t.z, z.x, z.z, ex, ez); if (Math.hypot(cx - t.x, cz - t.z) < z.w / 2 + t.r * .7) z.hit(t); } this.fx('beam', { x: z.x, z: z.z, a: z.a, len: z.len, w: z.w, c: z.c }); z.dead = true; continue; }
      if (z.dur === 0) { this.fire(z); this.fx(z.kind === 'thunder' ? 'thunder' : 'burst', { x: z.x, z: z.z, r: z.r, c: z.c }); z.dead = true; } else { while (z.next <= z.t - z.delay && z.next < z.dur) { this.fire(z); z.next += z.every; } if (z.t - z.delay >= z.dur) z.dead = true; }
    }
    this.zones = this.zones.filter(z => !z.dead);
  }
  fire(z) { if (z.ally) { for (const t of this.units) if (t.alive && t.team === z.team && Math.hypot(t.x - z.x, t.z - z.z) < z.r) z.hit(t); } else this.around(z.src, z.x, z.z, z.r, z.hit); }
  collide() {
    const us = this.units, n = us.length;
    for (let i = 0; i < n; i++) { const a = us[i]; if (!a.alive || a.big || a.dash || a.type === 'tower') continue; for (let j = i + 1; j < n; j++) { const b = us[j]; if (b.type !== a.type || !b.alive || b.dash) continue; const dx = b.x - a.x; if (dx > 2.5 || dx < -2.5) continue; const dz = b.z - a.z, m = (a.r + b.r) * .9, d2 = dx * dx + dz * dz; if (d2 >= m * m) continue; const d = Math.sqrt(d2) || .01, p = (m - d) * .25, nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0; a.x -= nx * p; a.z -= nz * p; b.x += nx * p; b.z += nz * p; } }
    for (const u of us) this.confine(u);
  }
  // 讓單位留在地圖內，並推出牆壁與建築
  confine(u) {
      if (!u.alive || u.dash || u.type === 'tower' || u.type === 'core' || u.big) return; u.x = clamp(u.x, -HW + 1.5, HW - 1.5); u.z = clamp(u.z, -HH + 1.5, HH - 1.5);
      if (this.nav.near[this.nav.cell(u.x, u.z)]) for (const w of WALLS) { if (Math.abs(u.x - w[0]) > 22) continue; const [cx, cz] = closestOnSeg(u.x, u.z, w[0], w[1], w[2], w[3]), d = Math.hypot(u.x - cx, u.z - cz), m = w[4] + u.r * .7; if (d < m) { const k = m / (d || .01); u.x = cx + (u.x - cx) * k; u.z = cz + (u.z - cz) * k; } }
      for (const o of this.blocks) { const dx = u.x - o.x; if (dx > 6 || dx < -6) continue; const dz = u.z - o.z, d = Math.hypot(dx, dz), m = o.r + u.r * .7; if (d < m) { const k = m / (d || .01), sl = u.type === 'minion' ? .06 : 0; u.x = o.x + dx * k - dz * sl; u.z = o.z + dz * k + dx * sl; } }
  }
}

// 依英雄定位分配路線：北路鬥士／坦克、打野刺客、中路法師、南路射手＋輔助
export function assignRoles(ids) {
  const want = [[0, ['fighter', 'tank']], ['jungle', ['assassin', 'fighter', 'tank']], [1, ['mage', 'marksman', 'assassin']], [2, ['marksman', 'mage']], [2, ['support', 'tank', 'mage']]], out = Array(ids.length).fill(null), slots = [];
  for (const [slot, pref] of want) { let k = -1; for (const r of pref) { k = ids.findIndex((h, i) => out[i] === null && HEROES[h].role === r); if (k >= 0) break; } if (k >= 0) out[k] = slot; else slots.push(slot); }
  return out.map(o => (o === null ? slots.shift() : o));
}
