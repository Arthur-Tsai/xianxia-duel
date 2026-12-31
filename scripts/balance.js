// 平行跑多場比賽統計平衡：node scripts/balance.js [場數]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { runMatch } from './match.js';
import { HEROES } from '../src/heroes.js';
if (!isMainThread) {
  for (const seed of workerData) { const { sim, ...m } = runMatch(seed); parentPort.postMessage({ ...m, h: sim.heroes.map(h => ({ id: h.hid, team: h.team, k: h.k, d: h.d, a: h.a, dealt: h.dealt / sim.time * 60, cs: h.cs, lv: h.level })) }); }
} else {
  const n = +process.argv[2] || 24, W = 4, out = []; const t0 = Date.now();
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise((ok, no) => { const k = new Worker(new URL(import.meta.url), { workerData: Array.from({ length: n }, (_, i) => i + 1).filter(i => i % W === w) }); k.on('message', m => out.push(m)); k.on('error', no); k.on('exit', ok); })));
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  console.log(`${n} 場 ${((Date.now() - t0) / 1000).toFixed(1)}s｜左勝 ${out.filter(m => m.win === 0).length} 右勝 ${out.filter(m => m.win === 1).length} 未結束 ${out.filter(m => m.win < 0).length}｜平均 ${avg(out.map(m => m.min)).toFixed(1)} 分（${Math.min(...out.map(m => m.min))}–${Math.max(...out.map(m => m.min))}）｜平均擊殺 ${avg(out.map(m => m.kills[0] + m.kills[1])).toFixed(1)}｜首塔 ${avg(out.map(m => m.firstTower ?? 40)).toFixed(1)} 分`);
  for (const id in HEROES) { const l = out.flatMap(m => m.h.filter(h => h.id === id).map(h => ({ ...h, w: h.team === m.win }))); if (l.length) console.log(HEROES[id].n.padEnd(5, '　'), `場 ${l.length} 勝率 ${(avg(l.map(h => +h.w)) * 100).toFixed(0)}% KDA ${avg(l.map(h => h.k)).toFixed(1)}/${avg(l.map(h => h.d)).toFixed(1)}/${avg(l.map(h => h.a)).toFixed(1)} 分均傷害 ${avg(l.map(h => h.dealt)).toFixed(0)} 補刀 ${avg(l.map(h => h.cs)).toFixed(0)} 等級 ${avg(l.map(h => h.lv)).toFixed(1)}`); }
}
