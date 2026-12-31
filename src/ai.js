import { LANES, SPAWN, CORES, laneProgress, lanePoint, laneTotal, dist, clamp } from './map.js';

const power = h => (.3 + .7 * h.hp / h.maxHp) * (3 + h.level + h.items.length * .9);
const towersOf = (s, team) => s.units.filter(u => u.team === team && u.alive && (u.type === 'tower' || u.type === 'core'));

export function teamPlan(s, team) {
  const foe = 1 - team, core = CORES[team], us = s.heroes.filter(h => h.team === team && h.alive), them = s.heroes.filter(h => h.team === foe && h.alive);
  const near = s.units.filter(u => u.alive && u.team === foe && dist(u, core) < 26 && u.vis[team]);
  if (near.some(u => u.type === 'hero') || near.length > 5) return { kind: 'defend', t: 4 };
  if (s.mode === 'duel') return { kind: 'lane', t: 6 };
  const beast = s.camps.at(-1).unit, adv = us.length - them.length;
  if (beast && us.length >= 4 && s.time > 270 && (adv >= 1 || beast.hp < beast.maxHp * .6 || s.rnd() < .22)) return { kind: 'beast', t: 16 };
  if (s.time > 450 || adv >= 3) {
    let best = 1, bv = -1e9;
    for (const l of s.lanes) { const n = towersOf(s, foe).filter(t => t.lane === l).length, v = -n * 10 + (l === 1 ? 3 : 0) + s.rnd() * 5; if (v > bv) { bv = v; best = l; } }
    return { kind: 'push', lane: best, t: 28 };
  }
  return { kind: 'lane', t: 6 };
}

export function aiThink(s, u) {
  const skill = s.aiSkill(u), ai = u.ai, foe = 1 - u.team, home = SPAWN[u.team], hp = u.hp / u.maxHp, plan = s.plans[u.team];
  if (!u.alive || u.dash || u.lock || s.has(u, 'stun')) return;
  const foes = s.heroes.filter(h => h.team === foe && h.alive && h.vis[u.team] && !s.has(h, 'untarget') && dist(h, u) < 19).sort((a, b) => dist(a, u) - dist(b, u));
  const mates = s.heroes.filter(h => h.team === u.team && h.alive && h !== u && dist(h, u) < 16);
  const close = foes[0], cd = close ? dist(close, u) : 99;
  if (u.recall) { if (cd > 15) return; u.recall = 0; }
  const atHome = dist(u, home) < 8; if (atHome && (hp < .92 || u.mp < u.maxMp * .8)) { u.order = null; return; }
  const go = (x, z) => { const o = u.order; if (o?.type === 'move' && Math.hypot(o.x - x, o.z - z) < 1.5 && u.path?.length) return; if (Math.hypot(u.x - x, u.z - z) < .8) return; s.command(u, { type: 'move', x, z }); };
  const hitT = t => { if (!t?.alive) return; if (u.order?.type === 'attack' && u.order.target === t) return; s.command(u, { type: 'attack', target: t }); };
  const foeTower = towersOf(s, foe).sort((a, b) => dist(a, u) - dist(b, u))[0], td = foeTower ? dist(foeTower, u) : 99;
  const cover = foeTower ? s.units.filter(m => m.type === 'minion' && m.alive && m.team === u.team && dist(m, foeTower) < 12).length : 9;
  const mine = power(u) + mates.reduce((a, h) => a + power(h), 0), theirs = foes.filter(h => dist(h, u) < 16).reduce((a, h) => a + power(h), 0) + (foes.length && td < 13 ? 7 : 0), ratio = foes.length ? mine / theirs : 9;

  // 撤退
  if (hp < (ratio < .8 ? .42 : .26) || (hp < .5 && u.mp < 40 && !foes.length && s.time - u.lastHurt > 4)) ai.retreat = true;
  if (ai.retreat && hp > .75) ai.retreat = false;
  if (ai.retreat) {
    if (hp < .35 && s.time - u.lastHurt < 1.5 && cd < 12) { s.mend(u); if (hp < .2 && cd < 7 && skill > 0) s.flash(u, u.x + (home.x - u.x), u.z + (home.z - u.z)); }
    if (close && cd < 11) defend(s, u, close, cd, home);
    if (!foes.length && dist(u, home) > 26 && td > 14 && s.time - u.lastHurt > 2) return s.startRecall(u);
    return go(home.x, home.z);
  }
  // 塔下安全
  if (foeTower && td < 14.2 && !s.immune(foeTower)) { if ((foeTower.target === u || cover < 2) && !(close && close.hp / close.maxHp < .18 && hp > .6)) { const a = Math.atan2(u.z - foeTower.z, u.x - foeTower.x), b = Math.atan2(home.z - u.z, home.x - u.x), q = u.team ? 1 : -1; return go(u.x + Math.cos(a) * 5 + Math.cos(b) * 2 + q, u.z + Math.sin(a) * 5 + Math.sin(b) * 2); } }
  // 補治療
  if (u.def.skills[1].ai === 'heal' && s.skillReady(u, 1) && (hp < .7 || mates.some(m => dist(m, u) < 11 && m.hp / m.maxHp < .65))) s.cast(u, 1, u.x, u.z);
  // 交戰
  if (close) {
    const reach = u.st.range + (u.st.range > 5 ? 5 : 9);
    let t = foes.filter(h => dist(h, u) < reach).sort((a, b) => a.hp + dist(a, u) * 45 - b.hp - dist(b, u) * 45)[0];
    if (t) {
      const kill = t.hp < u.st.atk * 3.2 + (u.mp > 100 ? 160 + u.level * 25 : 0), bold = plan.kind === 'lane' ? 1.12 : .9;
      if (kill && ratio > .7 || ratio > bold) { fight(s, u, t, foes, mates, skill, go, hitT); return; }
      if (skill > 0 || s.rnd() < .4) poke(s, u, t, skill);
      if (s.inRange(u, t) && u.atkCd <= 0 && ratio > .7) return hitT(t);
      if (ratio < .75 && cd < 13) { const a = Math.atan2(home.z - u.z, home.x - u.x); defend(s, u, close, cd, home); const p = s.nav.free(u.x + Math.cos(a) * 9, u.z + Math.sin(a) * 9); return go(p.x, p.z); }
    }
  }
  // 順路撿靈物
  if (!foes.length && (hp < .85 || !s.units.some(m => m.type === 'minion' && m.alive && m.team === foe && dist(m, u) < u.st.range + 5))) { const p = s.picks.filter(p => p.ready && dist(p, u) < (s.mode === 'duel' ? 22 : 9) && (u.team ? p.x > -2 : p.x < 2)).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (p) return go(p.x, p.z); }
  // 古鐘
  const b = s.bell; if (b.ready && plan.kind !== 'defend' && plan.kind !== 'beast' && ratio > .8) { const cand = s.heroes.filter(h => h.team === u.team && h.alive && (!h.human || h.bot) && !h.ai.retreat && h.role !== 2).sort((p, q) => dist(p, b) - dist(q, b)).slice(0, 2); if (cand.includes(u) && dist(u, b) < 48) { if (dist(u, b) < 2.5) { u.order = null; return; } return go(b.x + (u.team ? 1 : -1), b.z); } }
  if (plan.kind === 'beast' && u.role !== 0) { const m = s.camps.at(-1).unit; if (m) { const c = s.heroes.filter(h => h.team === u.team && h.alive && dist(h, m) < 14).length; if (c >= 3 || m.target) { if (dist(u, m) < 14) { farmCast(s, u, m); return hitT(m); } } return go(m.x + (u.team ? 9 : -9), m.z + 2); } }
  // 一對一：兵線空檔去打附近野怪
  if (s.mode === 'duel' && !foes.length && hp > .55 && !s.units.some(m => m.type === 'minion' && m.alive && m.team === foe && m.vis[u.team] && dist(m, u) < 24)) { const c = s.camps.filter(c => c.unit && c.side === u.team && dist(c, u) < 32 && Math.abs(c.z) < 26).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (c) { const m = c.unit; if (dist(m, u) < u.st.range + 5) { farmCast(s, u, m); return m.alive && hitT(m); } return go(c.x, c.z); } }
  if (u.role === 'jungle' && !(plan.kind === 'push' && s.time > 560) && plan.kind !== 'defend') { if (jungle(s, u, go, hitT, foes)) return; }
  let lane = u.role === 'jungle' ? 1 : u.role;
  if (plan.kind === 'push' && !(u.role === 0 && plan.lane !== 0 && s.time < 780)) lane = plan.lane;
  if (plan.kind === 'defend') { const c = CORES[u.team], t = s.nearestEnemy(u, c.x, c.z, 24); if (t) { if (dist(u, t) < 14) { farmCast(s, u, t); return hitT(t); } return go(t.x, t.z); } }
  laning(s, u, lane, go, hitT, foeTower, td, cover, foes);
}

function laning(s, u, lane, go, hitT, foeTower, td, cover, foes) {
  const dir = u.team ? -1 : 1, tot = laneTotal(lane), prog = o => { const p = laneProgress(lane, o.x, o.z); return u.team ? tot - p : p; };
  const ms = s.units.filter(m => m.type === 'minion' && m.alive && m.lane === lane), own = ms.filter(m => m.team === u.team);
  const near = ms.filter(m => m.team !== u.team && m.vis[u.team] && dist(m, u) < u.st.range + 6), dmg = u.st.atk;
  const sup = u.def.role === 'support', adc = sup && s.heroes.some(h => h.alive && h.team === u.team && h.role === 2 && h !== u && dist(h, u) < 14);
  if (near.length) {
    const lh = near.filter(m => m.hp < dmg * 1.15 && dist(m, u) < u.st.range + 3).sort((a, b) => a.hp - b.hp)[0]; if (lh && !adc) return hitT(lh);
    if (near.length >= 3 && u.mp > u.maxMp * .5) farmCast(s, u, near.sort((a, b) => dist(a, u) - dist(b, u))[0]);
    if (own.some(m => dist(m, u) < 12) || u.level > 6) { const t = near.sort((a, b) => a.hp - b.hp + (dist(a, u) - dist(b, u)) * 20)[0]; if (!(adc && t.hp < t.maxHp * .4)) return hitT(t); }
  }
  if (foeTower && td < u.st.range + 9 && cover >= 2 && s.canHit(u, foeTower) && foeTower.target !== u) return hitT(foeTower);
  let front = own.length ? Math.max(...own.map(prog)) : 0;
  const tw = s.units.filter(t => t.type === 'tower' && t.alive && t.team === u.team && t.lane === lane).map(prog); const hold = tw.length ? Math.max(...tw) + 3 : 14;
  front = Math.max(front - (u.st.range > 5 ? 5 : 2.5), Math.min(hold, tot)); const side = ((u.id % 3) - 1) * 1.6, p = lanePoint(lane, u.team ? tot - front : front);
  const e = lanePoint(lane, tot / 2); void e; go(p.x - dir * .5, clamp(p.z + side, -55, 55));
}
function jungle(s, u, go, hitT, foes) {
  const ai = u.ai;
  if (ai.gank && (ai.gankT -= .25) > 0 && ai.gank.alive && ai.gank.vis[u.team] && u.hp > u.maxHp * .5) return go(ai.gank.x, ai.gank.z), true; ai.gank = null;
  if (u.level >= 3 && u.hp > u.maxHp * .65 && s.rnd() < .06) { const t = s.heroes.filter(h => h.team !== u.team && h.alive && h.vis[u.team] && dist(h, u) < 48 && (u.team ? h.x > -8 : h.x < 8)).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (t) { ai.gank = t; ai.gankT = 9; return go(t.x, t.z), true; } }
  const c = s.camps.filter(c => c.unit && c.side === u.team).sort((a, b) => dist(a, u) - dist(b, u))[0]; if (!c) return false;
  const m = c.unit; if (dist(m, u) < u.st.range + 5) { farmCast(s, u, m); if (m.alive) hitT(m); } else go(c.x, c.z); return true;
}
// 預判目標走位，難度越低誤差越大
function lead(s, u, t, k, skill) { const v = t.path?.length && !s.has(t, 'stun') && !s.has(t, 'root') ? t.st.ms : 0, tt = k.speed ? dist(u, t) / k.speed : k.aim === 'point' ? .45 : .1, e = [3, 1.2, .5][skill], q = skill === 0 ? 0 : 1; return [t.x + Math.cos(t.ang) * v * tt * q + (s.rnd() - .5) * e * 2, t.z + Math.sin(t.ang) * v * tt * q + (s.rnd() - .5) * e * 2]; }
function poke(s, u, t, skill) { const k = u.def.skills[0], d = dist(u, t); if ((k.ai === 'poke' || k.ai === 'unit' || k.ai === 'near') && s.skillReady(u, 0) && u.mp > u.maxMp * .35 && d < k.range + (k.ai === 'near' ? 0 : -.5)) s.cast(u, 0, ...(k.ai === 'unit' ? [t.x, t.z] : lead(s, u, t, k, skill))); }
function farmCast(s, u, t) { if (u.mp < u.maxMp * .4) return; const d = dist(u, t); u.def.skills.slice(0, 2).forEach((k, i) => { if (!s.skillReady(u, i)) return; if (['poke', 'unit', 'zone'].includes(k.ai) && d < k.range || k.ai === 'near' && d < k.range || k.ai === 'steroid' && d < k.range || k.ai === 'gap' && t.type === 'monster' && d < k.range) s.cast(u, i, t.x, t.z); }); }
function defend(s, u, t, d, home) {
  u.def.skills.forEach((k, i) => { if (i === 2 || !s.skillReady(u, i)) return;
    if (k.ai === 'gap' || k.ai === 'kite' || k.ai === 'move') { if (d < 8 && u.ai.retreat) s.cast(u, i, u.x + (home.x - u.x), u.z + (home.z - u.z)); }
    else if (k.ai === 'peel' && d < 5 || k.ai === 'shield' && d < 7 || k.ai === 'near' && d < k.range || k.ai === 'heal') s.cast(u, i, u.x, u.z);
    else if (k.ai === 'poke' && k.bind || k.ai === 'zone') { if (d < k.range) s.cast(u, i, t.x, t.z); } });
}
function fight(s, u, t, foes, mates, skill, go, hitT) {
  const d = dist(u, t), hp = u.hp / u.maxHp; if (hp < .4 && s.time - u.lastHurt < 1) s.mend(u);
  for (const i of [2, 1, 0, 3]) {
    if (!s.skillReady(u, i) || (skill === 0 && s.rnd() < .65)) continue; const k = u.def.skills[i], n = foes.filter(f => dist(f, u) < (k.r || 5)).length, big = t.hp > u.st.atk * 1.5; let ok = false, a = [t.x, t.z];
    if (k.ai === 'poke') { ok = d < k.range - .5; a = lead(s, u, t, k, skill); } else if (k.ai === 'zone') { ok = d < k.range + 1; a = lead(s, u, t, k, skill); }
    else if (k.ai === 'burst') { ok = d < Math.min(k.range, 15) - 1 && big && t.hp / t.maxHp < .75; a = lead(s, u, t, k, skill); } else if (k.ai === 'snipe') { ok = d < 24 && big && t.hp / t.maxHp < .7; a = lead(s, u, t, k, skill); }
    else if (k.ai === 'gap') ok = d < k.range + 1 && (d > 2.2 || i === 0); else if (k.ai === 'unit') ok = d < k.range; else if (k.ai === 'near') ok = d < k.range; else if (k.ai === 'shield') ok = d < 6 && (hp < .8 || d < 4);
    else if (k.ai === 'steroid') ok = d < u.st.range + 1; else if (k.ai === 'kite') { if (d < 6) { ok = true; a = [u.x * 2 - t.x, u.z * 2 - t.z]; } else ok = d > u.st.range && d < u.st.range + 5; } else if (k.ai === 'move') { if (u.st.range > 5) { ok = d < 4.5; a = [u.x * 2 - t.x, u.z * 2 - t.z]; } else ok = d > 4 && d < k.range + 2 && (big || t.hp / t.maxHp < .4); } else if (k.ai === 'peel') ok = d < k.r;
    else if (k.ai === 'multi') ok = n >= 2 || (n >= 1 && (k.solo || mates.length || t.hp / t.maxHp < .5)) && big; else if (k.ai === 'ally') { ok = mates.concat(u).some(m => m.hp / m.maxHp < .55 && dist(m, u) < 10); a = [u.x, u.z]; } else if (k.ai === 'heal') ok = hp < .7 || mates.some(m => m.hp / m.maxHp < .7);
    if (ok && s.cast(u, i, ...a)) break;
  }
  if (u.dash || u.lock) return;
  if (u.st.range > 5 && u.atkCd > .25 && u.wind <= 0 && skill > 0) { if (d < u.st.range - 2.5) { const a = Math.atan2(u.z - t.z, u.x - t.x), p = s.nav.free(u.x + Math.cos(a) * 3, u.z + Math.sin(a) * 3); return go(p.x, p.z); } if (d < u.st.range) return; }
  hitT(t);
}
