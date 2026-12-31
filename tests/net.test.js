import test from 'node:test'; import assert from 'node:assert/strict';
import { Sim, DT } from '../src/sim.js'; import { HostLink, GuestSim } from '../src/net.js'; import { HERO_IDS } from '../src/heroes.js'; import { WALLS, CAMPS, PICKUPS, closestOnSeg } from '../src/map.js';
// 以固定延遲（單向 delay 個 tick）模擬連線，資料一律經過 JSON
function pair({ a = 'yan', b = 'ling', delay = 2, seed = 3 } = {}) {
  const up = [], down = []; let t = 0; const host = new Sim({ blue: [a], red: [b], player: 0, mode: 'duel', humans: [0, 1], seed }); let bytes = 0, snaps = 0;
  const link = new HostLink(host, m => { const s = JSON.stringify(m); bytes += s.length; snaps++; down.push([t + delay, s]); }), guest = new GuestSim({ mine: b, foe: a, send: m => up.push([t + delay, JSON.stringify(m)]) });
  const step = () => { t++; while (up.length && up[0][0] <= t) link.input(JSON.parse(up.shift()[1])); host.tick(); link.capture(); link.update(DT, false); host.events.length = 0; while (down.length && down[0][0] <= t) guest.receive(JSON.parse(down.shift()[1])); guest.tick(); };
  return { host, guest, link, step, run: (sec, fn) => { for (let i = 0; i < sec / DT; i++) { fn?.(i); step(); guest.events.length = 0; } }, stat: () => ({ bytes, snaps }) };
}
const near = (x, y, e, m) => assert.ok(Math.abs(x - y) <= e, `${m}: ${x} vs ${y}`);

test('地圖左右對稱，鏡像後位置與物件一致', () => { const has = (l, f) => l.every(p => l.some(q => f(p, q))); assert.ok(has(PICKUPS, (p, q) => q.x === -p.x && q.z === p.z && q.kind === p.kind)); assert.ok(has(CAMPS, (p, q) => q.x === -p.x && q.z === p.z && q.kind === p.kind)); assert.ok(has(WALLS, (p, q) => q[0] === -p[0] && q[1] === p[1] && q[2] === -p[2] && q[3] === p[3])); });
test('訪客搖桿移動：兩端位置一致且不穿牆', () => {
  const p = pair(), g = p.guest.player, h = p.host.heroes[1]; p.run(1); let jump = 0, lx = g.x, lz = g.z; p.run(14, i => { g.stick = i < 330 ? { x: Math.cos(i / 60), z: Math.sin(i / 45) } : null; if (i > 5) jump = Math.max(jump, Math.hypot(g.x - lx, g.z - lz)); lx = g.x; lz = g.z; });
  near(g.x, -h.x, .3, 'x'); near(g.z, h.z, .3, 'z'); assert.ok(jump < .6, `單格跳動 ${jump}`); for (const w of WALLS) { const [x, z] = closestOnSeg(g.x, g.z, ...w); assert.ok(Math.hypot(x - g.x, z - g.z) > w[4] - .2); }
});
test('訪客能普攻、施法、購買，房主端生效', () => {
  const p = pair(), { host, guest } = p, h = host.heroes[1], g = guest.player; p.run(1); h.x = 1; h.z = 0; host.player.x = 5; host.player.z = 0; host.player.bot = false; p.run(1); assert.ok(guest.heroes[1].vis[0]); near(guest.heroes[1].x, -5, .3, '敵方鏡像位置');
  const hp = host.player.hp; guest.command(g, { type: 'attack', target: guest.heroes[1] }); p.run(1.5); assert.ok(host.player.hp < hp, '普攻造成傷害'); assert.ok(guest.cast(g, 0, guest.heroes[1].x, guest.heroes[1].z)); assert.equal(guest.cast(g, 0, 0, 0), false); p.run(.5); assert.ok(h.cds[0] > 0, '房主端進入冷卻'); near(g.cds[0], h.cds[0], .4, '冷卻同步');
  g.autoBuy = false; p.run(.3); h.gold = 3000; h.items = []; p.run(.3); assert.ok(guest.buy(g, 'blade')); p.run(.3); assert.deepEqual(h.items, ['blade']); assert.deepEqual(g.items, ['blade']); near(g.st.atk, h.st.atk, .01, '數值一致');
});
test('看不到的敵人不會把位置送給訪客', () => { const p = pair(); p.run(2); const m = p.link.snapshot(), e = m.u.find(u => u[0] === p.host.player.id); assert.deepEqual(e.slice(1, 6), [0, 0, 0, 0, 0]); assert.equal(p.guest.heroes[1].vis[0], false); });
test('不合理的訪客輸入不會弄壞房主端', () => {
  const p = pair(); p.run(1); for (const m of [{ t: 'i', s: [NaN, 'x'] }, { t: 'i', s: [1e9, 0], a: 'x', e: 'y' }, { t: 'i' }, { t: 'c', c: 'order', o: 'attack', id: 999999 }, { t: 'c', c: 'order', o: 'move', x: 1e12, z: null }, { t: 'c', c: 'cast', i: 9 }, { t: 'c', c: 'cast', i: 0, x: null }, { t: 'c', c: 'buy', id: '__proto__' }, { t: 'c', c: 'buy', id: 'toString' }, { t: 'c', c: 'sell', i: 99 }, { t: 'c', c: 'flash', x: Infinity }, { t: '?' }]) { p.link.input(m); p.run(.2); }
  for (const u of p.host.units) assert.ok(Number.isFinite(u.x + u.z + u.hp)); assert.ok(Math.abs(p.host.heroes[1].x) < 100);
});
test('整局聯機：雙方亂打到分出勝負，狀態與結果一致', () => {
  const p = pair({ a: 'zhu', b: 'lei', delay: 3, seed: 11 }), { host, guest } = p; host.player.bot = true; let q = 9; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, g = guest.player, kinds = new Set(); let worst = 0;
  for (let i = 0; i < 30 * 60 * 20 && host.winner < 0; i++) {
    if (i % 15 === 0) { const a = Math.atan2(-g.z, 80 - g.x) + (r() - .5) * 2.4; g.stick = r() < .75 ? { x: Math.cos(a), z: Math.sin(a) } : null; g.atkT = guest.acquire(g, g.st.range + 1); if (!g.atkT) g.swingAt = guest.time; guest.cast(g, Math.floor(r() * 3), g.x + Math.cos(a) * 7, g.z + Math.sin(a) * 7); if (r() < .02) guest.flash(g, g.x + 5, g.z); if (r() < .02) guest.mend(g); }
    p.step(); for (const e of guest.events) kinds.add(e.t); guest.events.length = 0; for (const u of guest.units) assert.ok(Number.isFinite(u.x + u.z + u.hp + u.ang), u.type); const h = host.heroes[1]; if (h.alive && g.alive && !h.dash && i > 60 && i % 30 === 0) worst = Math.max(worst, Math.hypot(g.x + h.x, g.z - h.z));
  }
  if (host.winner < 0) host.kill(host.units.find(u => u.type === 'core' && u.team === 1), host.player); p.link.update(1, false); p.run(.3); assert.equal(guest.winner, 1 - host.winner); assert.deepEqual(guest.kills, [host.kills[1], host.kills[0]]); assert.equal(g.level, host.heroes[1].level); assert.ok(guest.units.length < 140); for (const k of ['attack', 'cast', 'hit', 'level', 'kill', 'pick', 'gold', 'announce']) assert.ok(kinds.has(k), k);
  const s = p.stat(); console.log(`局長 ${(host.time / 60).toFixed(1)} 分，平均快照 ${Math.round(s.bytes / s.snaps)} 位元組，約 ${(s.bytes / host.time / 1024).toFixed(1)} KB/s，本機預測最大偏差 ${worst.toFixed(2)}`);
});
for (const id of HERO_IDS) test(`訪客可使用 ${id} 的全部技能`, () => { const p = pair({ a: 'pan', b: id }), { host, guest } = p, h = host.heroes[1], g = guest.player; p.run(1); h.level = 6; host.recalc(h); h.mp = h.maxMp; h.x = 2; h.z = 0; host.player.x = 5; host.player.z = 1; host.player.maxHp = host.player.hp = 9999; p.run(1); for (let i = 0; i < 4; i++) { h.mp = h.maxMp; host.player.x = h.x + 3; host.player.z = h.z; host.player.dash = null; p.run(.6); const e = guest.heroes[1]; assert.ok(guest.cast(g, i, e.x, e.z), `技能 ${i}`); p.run(1.6); assert.ok(h.cds[i] > 0, `技能 ${i} 未生效`); } });
