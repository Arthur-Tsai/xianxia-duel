// 長局壓力測試：以亂數模擬真人搖桿、施法、購物，找例外、NaN、慢 tick 與卡死的單位
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Sim } from '../src/sim.js'; import { HERO_IDS } from '../src/heroes.js'; import { ITEMS } from '../src/items.js';
if (isMainThread) {
  const N = +(process.argv[2] || 16), W = 6, out = []; let next = 0;
  await Promise.all(Array.from({ length: W }, () => new Promise(res => { const w = new Worker(new URL(import.meta.url), { workerData: 1 }); const go = () => next < N ? w.postMessage(next++) : (w.terminate(), res()); w.on('message', m => { out.push(m); go(); }); w.on('error', e => { out.push({ err: String(e.stack) }); res(); }); go(); })));
  const errs = {}; for (const o of out) if (o.err) (errs[o.err.split('\n').slice(0, 4).join(' | ')] ||= []).push(o.seed);
  console.log('局數', out.length, '例外', JSON.stringify(errs, null, 1)); console.log('最慢 tick(ms)', Math.max(...out.map(o => o.max || 0)).toFixed(1), '超過 16ms 次數', out.reduce((a, o) => a + (o.slow || 0), 0), 'NaN', out.filter(o => o.nan).map(o => o.nan), '卡住', out.flatMap(o => o.stuck || []).slice(0, 12), '單位上限', Math.max(...out.map(o => o.units || 0)), '分鐘', out.map(o => o.min).join(' '));
} else parentPort.on('message', seed => {
  let q = seed * 7919 + 17; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(r() * a.length)], sh = () => [...HERO_IDS].sort(() => r() - .5).slice(0, 5), blue = sh(), hid = HERO_IDS[seed % 8]; if (!blue.includes(hid)) blue[0] = hid; blue.sort((a, b) => (b === hid) - (a === hid));
  const o = { seed, max: 0, slow: 0, units: 0, stuck: [] }; let s; try {
    s = new Sim({ blue, red: sh(), player: 0, seed, difficulty: seed % 3 }); const u = s.player; let sx = 0, sz = 0, still = 0;
    while (s.winner < 0 && s.time < 1500) {
      if (s.frame % 20 === 0) { const a = r() * 6.28; if (r() < .75) { const t = r() < .5 ? { x: 80, z: 0 } : pick(s.heroes); const b = Math.atan2(t.z - u.z, t.x - u.x) + (r() - .5) * 1.4; u.stick = { x: Math.cos(b), z: Math.sin(b) }; } else { u.stick = null; if (r() < .3) s.command(u, { type: 'move', x: r() * 196 - 98, z: r() * 112 - 56 }); }
        if (u.alive) { u.atkT = s.acquire(u, u.st.range + 4); s.cast(u, Math.floor(r() * 3), u.x + Math.cos(a) * 8, u.z + Math.sin(a) * 8); if (r() < .02) s.flash(u, u.x + Math.cos(a) * 8, u.z + Math.sin(a) * 8); if (r() < .02) s.mend(u); if (r() < .02) s.startRecall(u); if (r() < .05) s.buy(u, pick(Object.keys(ITEMS))); if (r() < .01) s.sell(u, 0); } }
      const t = performance.now(); s.tick(); const d = performance.now() - t; if (s.frame > 200) { o.max = Math.max(o.max, d); if (d > 16) o.slow++; } s.events.length = 0; o.units = Math.max(o.units, s.units.length);
      if (s.frame % 90 === 0) for (const v of s.units) { if (!Number.isFinite(v.x + v.z + v.hp + v.ang + (v.mp ?? 0))) { o.nan = `${v.hid || v.kind || v.type}@${s.time | 0}`; } if (v.type === 'hero' && !v.isPlayer && v.alive && s.nav.blocked(v.x, v.z)) v._b = (v._b || 0) + 1; else v._b = 0; if (v._b > 4) { o.stuck.push(`${v.hid} (${v.x | 0},${v.z | 0}) ${s.time | 0}s`); v._b = -99; } if (v.type === 'minion') { if (Math.hypot(v.x - (v._x ?? 999), v.z - v._z) < .3 && !v.target) v._s = (v._s || 0) + 1; else v._s = 0; v._x = v.x; v._z = v.z; if (v._s === 6) o.stuck.push(`小兵 (${v.x | 0},${v.z | 0}) ${s.time | 0}s`); } }
      if (o.nan) break;
    } o.min = +(s.time / 60).toFixed(1);
  } catch (e) { o.err = String(e.stack); o.at = s?.time; } parentPort.postMessage(o);
});
