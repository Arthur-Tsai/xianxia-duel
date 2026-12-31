// 升級速度與局長：node scripts/pace.js
import { Worker, isMainThread, parentPort, workerData as w } from 'node:worker_threads';
import { Sim } from '../src/sim.js'; import { HERO_IDS as H } from '../src/heroes.js';
if (isMainThread) { const r = await Promise.all([0,1,2,3,4,5].map(i => new Promise(ok => new Worker(new URL(import.meta.url), { workerData: i }).on('message', ok)))); console.log(r.flat().join('\n')); }
else { const out = []; for (let k = 0; k < 4; k++) { const seed = w * 4 + k, duel = k < 3, s = new Sim({ blue: duel ? [H[seed % 8]] : H.slice(0, 5), red: duel ? [H[(seed * 3 + 1) % 8]] : H.slice(3, 8), seed, mode: duel ? 'duel' : 'five' }), lv = {}; let stuck = 0;
 while (s.winner < 0 && s.time < 1500) { s.tick(); s.events.length = 0; for (const h of s.heroes) { const q = lv[h.id] ||= {}; if (!q[h.level]) q[h.level] = (s.time / 60).toFixed(1); } if (s.frame % 90 === 0) for (const v of s.units) if (v.type === 'minion') { if (Math.hypot(v.x - (v._x ?? 999), v.z - v._z) < .3 && !v.target) { if (++v._s === 3) stuck++; } else v._s = 0; v._x = v.x; v._z = v.z; } }
 out.push(`${duel ? '1v1' : '5v5'} ${(s.time / 60).toFixed(1)}分 勝${s.winner} 擊殺${s.kills} 卡兵${stuck} 四級 ${s.heroes.map(h => lv[h.id][4] || '-').join('/')} 八級 ${s.heroes.map(h => lv[h.id][8] || '-').join('/')} 結束等級 ${s.heroes.map(h => h.level).join('/')}`); } parentPort.postMessage(out); }
