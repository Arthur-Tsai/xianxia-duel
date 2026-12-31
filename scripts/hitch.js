// 找出單次運算尖峰：統計每個 tick 的尋路次數與耗時
import { Sim } from '../src/sim.js'; import { Nav } from '../src/map.js'; import { HERO_IDS } from '../src/heroes.js';
let n = 0, tm = 0, empty = 0, who = new Map(), cur; const P = Nav.prototype.path; Nav.prototype.path = function (...a) { const t = performance.now(), r = P.apply(this, a); const d = performance.now() - t; n++; tm += d; if (!r.length) { empty++; const k = a.map(v => Math.round(v)).join(','); who.set(k, (who.get(k) || 0) + 1); } return r; };
const seed = +process.argv[2] || 1, s = new Sim({ blue: HERO_IDS.slice(0, 5), red: HERO_IDS.slice(3, 8), player: -1, seed }); const rows = [];
while (s.winner < 0 && s.time < 1200) { n = tm = 0; const t = performance.now(); s.tick(); rows.push({ s: +s.time.toFixed(1), ms: +(performance.now() - t).toFixed(1), n, path: +tm.toFixed(1), u: s.units.length }); s.events.length = 0; }
const tot = rows.reduce((a, r) => a + r.ms, 0); rows.sort((a, b) => b.ms - a.ms); console.log('平均', (tot / rows.length).toFixed(2), 'p99', rows[Math.floor(rows.length * .01)].ms, '空路徑', empty); console.table(rows.slice(0, 8)); console.log([...who].sort((a, b) => b[1] - a[1]).slice(0, 6));
