// 量測模擬速度：node scripts/profile.js [種子] [遊戲分鐘]
import { runMatch } from './match.js';
const [seed = 1, min = 6] = process.argv.slice(2).map(Number); const t = Date.now();
const { sim, ...m } = runMatch(seed, 1, min * 60);
console.log(JSON.stringify({ ...m, ms: Date.now() - t, units: sim.units.length, lv: sim.heroes.map(h => h.hid + h.level) }));
